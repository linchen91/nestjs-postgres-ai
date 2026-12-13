import { BadRequestException, Injectable } from '@nestjs/common';
import { LlmService } from './llm.service';

function buildMessages(stats: any) {
  const today = new Date().toISOString().slice(0, 10);
  const system =
    'You are a helpful assistant that summarizes text. ' +
    'You will receive a text input and your task is to provide a concise summary of the content. ';

  const deviceCount = stats?.deviceCount ?? stats?.deviceCounts ?? 0;
  const activeCount = stats?.activeCount ?? 0;
  const errorCount = stats?.errorCount ?? 0;
  const offlineCount = stats?.offlineCount ?? 0;

  const recent: any[] = stats?.RecUpdDevices ?? stats?.recUpdDevices ?? [];
  const updates = recent.length
    ? recent
        .map(
          (d) =>
            `- ${d.Name ?? d.name ?? '_'} status ${d.Status ?? d.status ?? '_'} updated Date ${d.UpdatedDate ?? d.updatedDate ?? '_'}`,
        )
        .join('\n')
    : 'No devices require updates.';

  const user =
    `Today is ${today}. Here are the device statistics:\n` +
    `- Total devices: ${deviceCount}\n` +
    `- Active devices: ${activeCount}\n` +
    `- Devices with errors: ${errorCount}\n` +
    `- Offline devices: ${offlineCount}\n` +
    `Devices that require updates:\n${updates}\n\n` +
    'Please provide a concise summary of the above information.';

  return [
    { role: 'system' as const, content: system },
    { role: 'user' as const, content: user },
  ];
}

@Injectable()
export class AiSummaryService {
  constructor(private readonly llm: LlmService) {}

  async summarize(payload: any) {
    const stats = payload?.stats;
    if (!stats) {
      throw new BadRequestException("Missing 'stats' in request payload.");
    }
    this.llm.assertConfigured();
    const summary = await this.llm.chat(buildMessages(stats), 0.2, 3);
    return { summary };
  }
}
