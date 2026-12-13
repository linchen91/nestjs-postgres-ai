import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { spawn } from 'child_process';
import { existsSync } from 'fs';
import { join } from 'path';

function runProcess(
  command: string,
  args: string[],
  cwd: string,
  timeoutMs: number,
): Promise<{ stdout: string; stderr: string; code: number | null }> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd,
      windowsHide: true,
    });
    let stdout = '';
    let stderr = '';
    let settled = false;

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill();
      reject(new Error(`Traffic detection timed out after ${timeoutMs}ms`));
    }, timeoutMs);

    child.stdout?.on('data', (chunk) => {
      stdout += chunk.toString();
    });
    child.stderr?.on('data', (chunk) => {
      stderr += chunk.toString();
    });
    child.on('error', (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(error);
    });
    child.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ stdout, stderr, code });
    });
  });
}

@Injectable()
export class TrafficService {
  private readonly logger = new Logger('Traffic');

  constructor(private readonly config: ConfigService) {}

  private findScript() {
    const candidates = [
      join(process.cwd(), 'ai', 'traffic_detect.py'),
      join(__dirname, 'traffic_detect.py'),
      join(__dirname, '..', '..', 'ai', 'traffic_detect.py'),
    ];
    return candidates.find((candidate) => existsSync(candidate)) ?? null;
  }

  private findModel() {
    const configured = this.config.get<string>('YOLO_MODEL_PATH');
    if (configured && existsSync(configured)) return configured;

    const candidates = [
      join(process.cwd(), 'yolov8n.pt'),
      join(process.cwd(), 'ai', 'yolov8n.pt'),
      'D:\\PY\\fastapi-postgres-ai\\yolov8n.pt',
    ];
    return (
      candidates.find((candidate) => existsSync(candidate)) ?? 'yolov8n.pt'
    );
  }

  async detect(body: any) {
    const rawUrl = String(body?.url ?? '').trim();
    if (!rawUrl)
      throw new BadRequestException("Missing 'url' in request body.");
    try {
      const parsed = new URL(rawUrl);
      if (!['http:', 'https:'].includes(parsed.protocol)) {
        throw new Error('Only http/https URLs are supported');
      }
    } catch {
      throw new BadRequestException(
        'The provided url is not a valid HTTP URL.',
      );
    }

    const script = this.findScript();
    if (!script) {
      throw new ServiceUnavailableException(
        'YOLO bridge script is missing. Expected ai/traffic_detect.py.',
      );
    }

    const python =
      this.config.get<string>('PYTHON_PATH') ||
      process.env.PYTHON_PATH ||
      'python';
    const payload = {
      url: rawUrl,
      model: this.findModel(),
      conf: body?.conf ?? 0.2,
      vehicle_classes: body?.vehicle_classes ?? null,
    };

    try {
      const result = await runProcess(
        python,
        [script, JSON.stringify(payload)],
        process.cwd(),
        90_000,
      );
      if (result.code !== 0) {
        throw new Error(
          result.stderr.trim() ||
            `YOLO process exited with code ${result.code}`,
        );
      }
      const parsed = JSON.parse(result.stdout.trim());
      return {
        vehicles: Number(parsed?.vehicles ?? 0),
        by_class: parsed?.by_class ?? {},
        image_base64: String(parsed?.image_base64 ?? ''),
      };
    } catch (error) {
      this.logger.warn(`Traffic detection failed: ${(error as Error).message}`);
      throw new ServiceUnavailableException(
        `Traffic detection failed: ${(error as Error).message}. ` +
          'Ensure Python, ultralytics, opencv-python and requests are installed, ' +
          'or set PYTHON_PATH and YOLO_MODEL_PATH.',
      );
    }
  }
}
