import {
  BadRequestException,
  HttpException,
  Injectable,
  Logger,
} from '@nestjs/common';
import { NewsService } from '../news/news.service';
import { LlmService } from './llm.service';

const CACHE_TTL_MS = 300_000;
const BAYERN_KEYWORDS = [
  'bayern',
  'bavaria',
  'münchen',
  'munich',
  'nürnberg',
  'nuremberg',
  'augsburg',
  'regensburg',
  'würzburg',
  'wurzburg',
  'ingolstadt',
];
const TRAFFIC_KEYWORDS = [
  'verkehr',
  'traffic',
  'stau',
  'meldung',
  'autobahn',
  'straße',
  'strasse',
  'road',
  'unfall',
  'accident',
  'br.de',
  'verkehrskarte',
  'verkehrsdaten',
];

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function isBayernTrafficQuery(query: string) {
  const text = query.toLowerCase();
  return (
    BAYERN_KEYWORDS.some((keyword) => text.includes(keyword)) &&
    TRAFFIC_KEYWORDS.some((keyword) => text.includes(keyword))
  );
}

@Injectable()
export class AiSearchService {
  private readonly logger = new Logger('AiSearch');
  private readonly cache = new Map<string, { result: string; at: number }>();

  constructor(
    private readonly llm: LlmService,
    private readonly news: NewsService,
  ) {}

  private getCached(query: string) {
    const entry = this.cache.get(query);
    if (entry && Date.now() - entry.at < CACHE_TTL_MS) return entry.result;
    this.cache.delete(query);
    return null;
  }

  private setCached(query: string, result: string) {
    this.cache.set(query, { result, at: Date.now() });
  }

  private async understand(query: string): Promise<string> {
    if (!this.llm.configured) return query;
    const prompt = `Analyze user queries: "${query}"

    Please complete two tasks:
    1. Concisely summarize what the user wants to know.
    2. Generate the most suitable search keywords (precise terms in either
        German or English, depending on the query's language).

    Format:
    Understanding: [Summary of user needs]
    Search Terms: [Best search keywords]`;

    try {
      const response = await this.llm.chat(
        [{ role: 'user', content: prompt }],
        0.7,
        1,
      );
      for (const marker of [
        'Search Terms：',
        'Search Terms:',
        'Search keywords：',
        'Search keywords:',
      ]) {
        const index = response.indexOf(marker);
        if (index !== -1) {
          const value = response.slice(index + marker.length).trim();
          if (value) return value;
        }
      }
    } catch (error) {
      this.logger.warn(
        `Query understanding failed, using raw query: ${(error as Error).message}`,
      );
    }
    return query;
  }

  private async tavilySearch(query: string): Promise<string> {
    if (!this.llm.tavilyKey) {
      throw new Error('TAVILY_API_KEY is missing');
    }
    const response = await fetch('https://api.tavily.com/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        api_key: this.llm.tavilyKey,
        query,
        search_depth: 'basic',
        include_answer: true,
        include_raw_content: false,
        max_results: 5,
      }),
      signal: AbortSignal.timeout(45_000),
    });
    if (!response.ok) {
      const text = await response.text().catch(() => '');
      throw new Error(
        `Tavily HTTP ${response.status}${text ? `: ${text.slice(0, 200)}` : ''}`,
      );
    }
    const json: any = await response.json();
    let results = '';
    if (json?.answer) {
      results += `Comprehensive Answer:\n${json.answer}\n\n`;
    }
    if (Array.isArray(json?.results) && json.results.length) {
      results += 'Related information:\n';
      json.results.slice(0, 3).forEach((item: any, index: number) => {
        results += `${index + 1}. ${item?.title ?? ''}\n${item?.content ?? ''}\nSource: ${item?.url ?? ''}\n\n`;
      });
    }
    return results || 'Sorry, no relevant information was found.';
  }

  private async trafficSearch(): Promise<string> {
    const data = await this.news.get();
    const messages = data.messages.map(
      (message) =>
        `[${message.category}] ${message.headline}\n${message.description}\nZeit: ${message.time}`,
    );
    let result = `Bayern Verkehrslage (BR.de) - Stand: ${data.timestamp}\n`;
    result += `Zusammenfassung: ${data.summary}\n`;
    result += `Gesamt: ${data.total} Meldungen\n\n`;
    result += messages.length
      ? messages.join('\n---\n')
      : 'Keine Meldungen verfügbar.';
    return result;
  }

  private async generateAnswer(
    original: string,
    searchResults: string,
    failed: boolean,
  ): Promise<string> {
    if (!this.llm.configured) {
      return `<h3>Search results</h3><pre>${escapeHtml(searchResults)}</pre>`;
    }

    if (failed) {
      const prompt = `The search API is temporarily unavailable; please answer the user's question based on existing knowledge.

        User's original question: ${original}

        Please provide a helpful answer in HTML format and indicate that it is based on existing knowledge.
        You MUST answer in the SAME language as the user's original question above.
        If the user asked in English, respond in English. If the user asked in German, respond in German.
        Use proper HTML tags like <h3>, <p>, <ul>, <li>, <code>, <pre>, <strong>, <em> for formatting.`;
      return this.llm.chat([{ role: 'user', content: prompt }], 0.7, 2);
    }

    const prompt = `Provide a complete and accurate answer to the user based on the following search results.

    User's original question: ${original}

    Search results:
    ${searchResults}

    Requirements:
    1. You MUST answer in the SAME language as the user's original question above. If the user asked in English, respond in English. If the user asked in German, respond in German. Do NOT switch languages based on the search results language.
    2. Synthesize search results to provide accurate and useful answers.
    3. For technical questions, provide specific solutions or code.
    4. Cite sources for key information.
    5. Ensure the answer is well-structured and easy to understand.
    6. If search results are incomplete, state this and offer supplementary suggestions.
    7. Format your answer using HTML tags: <h3>, <p>, <ul>, <li>, <code>, <pre>, <strong>, <em>, <a>, <blockquote>.
    8. Use <code> and <pre> for code snippets.
    9. Use <ul>/<li> for lists and <a href="..."> for links.
    10. Do NOT include <html>, <head>, <body> tags - just the content HTML.
    11. Do NOT include markdown formatting - use HTML only.`;

    return this.llm.chat([{ role: 'user', content: prompt }], 0.7, 2);
  }

  async search(payload: any) {
    const userInput = String(payload?.query ?? '').trim();
    if (!userInput) {
      throw new BadRequestException("Missing 'query' in request body.");
    }

    const cached = this.getCached(userInput);
    if (cached) return { search: cached };

    let searchQuery = userInput;
    let understood = userInput;
    if (this.llm.configured) {
      understood = await this.understand(userInput);
      searchQuery = understood;
    }

    let searchResults = '';
    let failed = false;

    if (isBayernTrafficQuery(`${userInput} ${understood}`)) {
      try {
        searchResults = await this.trafficSearch();
      } catch (error) {
        this.logger.warn(
          `BR.de traffic fetch failed: ${(error as Error).message}`,
        );
        failed = true;
        searchResults = `Search failed: ${(error as Error).message}`;
      }
    }

    if (!searchResults && !failed) {
      try {
        searchResults = await this.tavilySearch(searchQuery);
      } catch (error) {
        this.logger.warn(`Tavily search failed: ${(error as Error).message}`);
        failed = true;
        searchResults = `Search failed: ${(error as Error).message}`;
      }
    }

    try {
      const answer = await this.generateAnswer(
        userInput,
        searchResults,
        failed,
      );
      this.setCached(userInput, answer);
      return { search: answer };
    } catch (error) {
      if (error instanceof HttpException) throw error;
      throw new HttpException((error as Error).message || 'Search failed', 500);
    }
  }
}
