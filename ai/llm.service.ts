import {
  HttpException,
  Injectable,
  InternalServerErrorException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export type ChatMessage = {
  role: 'system' | 'user' | 'assistant';
  content: string;
};

const RETRYABLE_STATUS = new Set([429, 500, 502, 503, 504]);

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

@Injectable()
export class LlmService {
  constructor(private readonly config: ConfigService) {}

  get apiKey() {
    return this.config.get<string>('LLM_API_KEY') || '';
  }

  get baseUrl() {
    return (
      this.config.get<string>('LLM_BASE_URL') || 'https://openrouter.ai/api/v1'
    ).replace(/\/+$/, '');
  }

  get model() {
    return this.config.get<string>('LLM_BASE_MODEL') || '';
  }

  get tavilyKey() {
    return this.config.get<string>('TAVILY_API_KEY') || '';
  }

  get configured() {
    return Boolean(this.apiKey && this.baseUrl && this.model);
  }

  assertConfigured() {
    if (!this.configured) {
      throw new InternalServerErrorException(
        'LLM API configuration is missing (LLM_API_KEY, LLM_BASE_URL, LLM_BASE_MODEL).',
      );
    }
  }

  async chat(
    messages: ChatMessage[],
    temperature = 0.7,
    maxAttempts = 3,
  ): Promise<string> {
    this.assertConfigured();

    const headers: Record<string, string> = {
      Authorization: `Bearer ${this.apiKey}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': 'http://localhost:3000',
      'X-Title': 'nestjs-postgres-ai AI',
    };
    const payload = {
      model: this.model,
      messages,
      temperature,
    };

    let lastError: HttpException | null = null;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      let response: Response;
      try {
        response = await fetch(`${this.baseUrl}/chat/completions`, {
          method: 'POST',
          headers,
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(90_000),
        });
      } catch (error) {
        lastError = new ServiceUnavailableException(
          `LLM request failed: ${(error as Error).message}`,
        );
        if (attempt < maxAttempts - 1) {
          await sleep(2 ** (attempt + 1) * 1000);
          continue;
        }
        throw lastError;
      }

      if (response.ok) {
        const json: any = await response.json();
        const content = json?.choices?.[0]?.message?.content;
        if (typeof content === 'string') return content;
        throw new InternalServerErrorException(
          'LLM response did not contain any content.',
        );
      }

      let detail = `LLM API error (HTTP ${response.status}).`;
      try {
        const json: any = await response.json();
        const message = json?.error?.message;
        if (message) {
          detail = `LLM API error (HTTP ${response.status}): ${message}`;
        }
      } catch {
        /* keep default detail */
      }
      lastError = new HttpException(detail, response.status);

      if (RETRYABLE_STATUS.has(response.status) && attempt < maxAttempts - 1) {
        await sleep(2 ** (attempt + 1) * 1000);
        continue;
      }
      throw lastError;
    }

    throw lastError ?? new InternalServerErrorException('LLM request failed.');
  }
}
