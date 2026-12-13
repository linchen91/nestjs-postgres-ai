import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { TrafficMessage, TrafficResponse } from './news.types';

const TRAFFIC_JSON_URL =
  'https://www.br.de/verkehrskarte/verkehrsdaten/verkehrsmeldungen.json';
const CACHE_TTL_MS = 120_000;
const HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/58.0.3029.110 Safari/537.3',
};

@Injectable()
export class NewsService implements OnModuleInit {
  private readonly logger = new Logger('News');
  private cache?: { data: TrafficResponse; at: number };

  async onModuleInit() {
    try {
      const data = await this.fetchLive();
      this.cache = { data, at: Date.now() };
      this.logger.log(`Traffic cache pre-warmed: ${data.total} messages`);
    } catch (error) {
      this.logger.warn(
        `Traffic cache pre-warm failed: ${(error as Error).message}`,
      );
    }
  }

  private async fetchLive(): Promise<TrafficResponse> {
    const response = await fetch(TRAFFIC_JSON_URL, {
      headers: HEADERS,
      redirect: 'follow',
    });
    if (!response.ok) {
      throw new Error(`BR.de returned HTTP ${response.status}`);
    }
    return this.parse(await response.json());
  }

  private parse(raw: any): TrafficResponse {
    const messages: TrafficMessage[] = [];
    for (const category of raw?.bmtKategorien ?? []) {
      const categoryTitle = category?.titel ?? '';
      const categoryId = category?.kategorieId ?? '';
      for (const message of category?.meldungen ?? []) {
        messages.push({
          id: String(message?.metasMeldungsID ?? ''),
          category: String(categoryTitle),
          category_id: String(categoryId),
          headline: String(message?.headline ?? ''),
          description: Array.isArray(message?.absatz)
            ? message.absatz.join('\n')
            : String(message?.absatz ?? ''),
          time: String(message?.meldungsZeit ?? ''),
          visualization: String(message?.visualisierung ?? ''),
          lat: Number(message?.lat ?? 0),
          lon: Number(message?.lon ?? 0),
          both_directions: Boolean(message?.beideRichtungen),
        });
      }
    }
    return {
      summary: String(raw?.verkehrslageHinweis ?? ''),
      timestamp: String(raw?.exportZeitstempel ?? ''),
      total: messages.length,
      messages,
    };
  }

  async get(force = false): Promise<TrafficResponse> {
    if (!force && this.cache && Date.now() - this.cache.at < CACHE_TTL_MS) {
      return this.cache.data;
    }
    const data = await this.fetchLive();
    this.cache = { data, at: Date.now() };
    return data;
  }
}
