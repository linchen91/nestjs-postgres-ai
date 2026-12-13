import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { WebSocket } from 'ws';
import { Device } from '../devices/device.entity';
import { EventInDto, TrafficEvent } from './event.dto';

function pad(value: number) {
  return String(value).padStart(2, '0');
}

function formatMunich(date: Date): string {
  // Fixed UTC+2, matching the FastAPI implementation.
  const shifted = new Date(date.getTime() + 2 * 3600 * 1000);
  return (
    `${shifted.getUTCFullYear()}-${pad(shifted.getUTCMonth() + 1)}-${pad(shifted.getUTCDate())} ` +
    `${pad(shifted.getUTCHours())}:${pad(shifted.getUTCMinutes())}:${pad(shifted.getUTCSeconds())}`
  );
}

function normalizeTime(value?: string): string {
  if (!value) return formatMunich(new Date());
  const text = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(text)) return text;
  const parsed = new Date(text);
  if (Number.isNaN(parsed.getTime())) return formatMunich(new Date());
  return formatMunich(parsed);
}

@Injectable()
export class EventService {
  private readonly logger = new Logger('Events');
  private readonly events = new Map<string, TrafficEvent>();
  private readonly clients = new Set<WebSocket>();

  constructor(
    @InjectRepository(Device)
    private readonly deviceRepo: Repository<Device>,
  ) {}

  snapshot(): TrafficEvent[] {
    return Array.from(this.events.values());
  }

  addClient(client: WebSocket) {
    this.clients.add(client);
  }

  removeClient(client: WebSocket) {
    this.clients.delete(client);
  }

  broadcast(message: unknown) {
    const text = JSON.stringify(message);
    for (const client of Array.from(this.clients)) {
      try {
        if (client.readyState === WebSocket.OPEN) client.send(text);
        else this.clients.delete(client);
      } catch {
        this.clients.delete(client);
      }
    }
  }

  async upsert(input: EventInDto): Promise<TrafficEvent> {
    const event: TrafficEvent = {
      deviceid: String(input.deviceid ?? '').trim(),
      devicename: String(input.devicename ?? '').trim(),
      status: String(input.status ?? '').trim(),
      type: String(input.type ?? '').trim(),
      eventtime: normalizeTime(input.eventtime),
    };

    this.events.set(event.deviceid, event);
    this.broadcast({ kind: 'event', payload: event });

    try {
      const device = await this.deviceRepo.findOne({
        where: { Code: event.deviceid },
      });
      if (device) {
        device.Status = event.status;
        device.UpdatedDate = new Date(
          event.eventtime.replace(' ', 'T') + '+02:00',
        );
        await this.deviceRepo.save(device);
      }
    } catch (error) {
      this.logger.warn(
        `Could not update device status for ${event.deviceid}: ${(error as Error).message}`,
      );
    }

    return event;
  }
}
