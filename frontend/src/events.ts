import { reactive } from 'vue';
import api from './api';
import { wsUrl } from './config';
import type { DeviceEvent } from './types';

function parseTime(value?: string): Date {
  if (!value) return new Date();
  const date = new Date(String(value).replace(' ', 'T'));
  return Number.isNaN(date.getTime()) ? new Date() : date;
}

export interface EventState {
  events: DeviceEvent[];
  hasUnread: boolean;
  connected: boolean;
}

export const eventState = reactive<EventState>({
  events: [],
  hasUnread: false,
  connected: false,
});

let socket: WebSocket | null = null;
let pingTimer: ReturnType<typeof setInterval> | null = null;
let cancelled = false;

function sortEvents(list: DeviceEvent[]): DeviceEvent[] {
  return [...list].sort(
    (a, b) =>
      parseTime(b.eventtime).getTime() - parseTime(a.eventtime).getTime(),
  );
}

function applyList(list: DeviceEvent[]): void {
  const map = new Map<string, DeviceEvent>();
  for (const item of list) map.set(item.deviceid, item);
  eventState.events = sortEvents(Array.from(map.values()));
}

function applyEvent(item: DeviceEvent): void {
  const map = new Map<string, DeviceEvent>(
    eventState.events.map((event) => [event.deviceid, event]),
  );
  map.set(item.deviceid, item);
  eventState.events = sortEvents(Array.from(map.values()));
  eventState.hasUnread = true;
}

export function markEventsRead(): void {
  eventState.hasUnread = false;
}

export function startEvents(): void {
  stopEvents();
  const token = localStorage.getItem('token');
  if (!token) return;
  cancelled = false;

  api
    .get<DeviceEvent[]>('/events')
    .then((response) => {
      if (!cancelled && Array.isArray(response.data)) applyList(response.data);
    })
    .catch(() => {
      /* snapshot unavailable, the socket may still connect */
    });

  const url = `${wsUrl('/events/ws')}?token=${encodeURIComponent(token)}`;
  try {
    socket = new WebSocket(url);
  } catch {
    return;
  }

  socket.onopen = () => {
    eventState.connected = true;
    pingTimer = setInterval(() => {
      try {
        socket?.send('ping');
      } catch {
        /* ignore */
      }
    }, 30_000);
  };

  socket.onmessage = (event: MessageEvent<string>) => {
    try {
      const message = JSON.parse(event.data) as {
        kind?: string;
        payload?: unknown;
      };
      if (message.kind === 'snapshot' && Array.isArray(message.payload)) {
        applyList(message.payload as DeviceEvent[]);
      } else if (
        message.kind === 'event' &&
        message.payload &&
        typeof message.payload === 'object'
      ) {
        applyEvent(message.payload as DeviceEvent);
      }
    } catch {
      /* ignore malformed messages */
    }
  };

  socket.onclose = () => {
    eventState.connected = false;
    if (pingTimer) clearInterval(pingTimer);
    pingTimer = null;
  };
}

export function stopEvents(): void {
  cancelled = true;
  if (pingTimer) clearInterval(pingTimer);
  pingTimer = null;
  try {
    socket?.close();
  } catch {
    /* ignore */
  }
  socket = null;
  eventState.connected = false;
}
