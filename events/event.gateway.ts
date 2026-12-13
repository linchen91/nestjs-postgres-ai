import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { WebSocketServer } from 'ws';
import { User } from '../users/user.entity';
import { EventService } from './event.service';

@Injectable()
export class EventGateway implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('EventsGateway');
  private wss?: WebSocketServer;

  constructor(
    private readonly adapterHost: HttpAdapterHost,
    private readonly jwtService: JwtService,
    private readonly eventService: EventService,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
  ) {}

  onModuleInit() {
    const server = this.adapterHost.httpAdapter?.getHttpServer();
    if (!server) return;

    this.wss = new WebSocketServer({ noServer: true });

    server.on('upgrade', (request: any, socket: any, head: any) => {
      let pathname = '';
      let token = '';
      try {
        const url = new URL(request.url ?? '/', 'http://localhost');
        pathname = url.pathname;
        token = url.searchParams.get('token') ?? '';
      } catch {
        return;
      }

      if (pathname !== '/events/ws') return;

      void this.handleUpgrade(request, socket, head, token);
    });

    this.wss.on('connection', (ws: any) => {
      this.eventService.addClient(ws);
      ws.send(
        JSON.stringify({
          kind: 'snapshot',
          payload: this.eventService.snapshot(),
        }),
      );

      ws.on('message', (data: any) => {
        if (data?.toString() === 'ping') {
          try {
            ws.send(
              JSON.stringify({
                kind: 'pong',
                time: new Date().toISOString(),
              }),
            );
          } catch {
            /* ignore */
          }
        }
      });
      ws.on('close', () => this.eventService.removeClient(ws));
      ws.on('error', () => this.eventService.removeClient(ws));
    });
  }

  private async handleUpgrade(
    request: any,
    socket: any,
    head: any,
    token: string,
  ) {
    try {
      if (!token) throw new Error('Missing token');
      const payload = this.jwtService.verify<{ sub?: string }>(token);
      if (!payload?.sub) throw new Error('Invalid token');
      const user = await this.userRepo.findOne({
        where: { Account: payload.sub },
      });
      if (!user) throw new Error('User not found');

      this.wss?.handleUpgrade(request, socket, head, (ws) => {
        this.wss?.emit('connection', ws, request);
      });
    } catch (error) {
      this.logger.debug(`Rejected event socket: ${(error as Error).message}`);
      try {
        socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      } catch {
        /* ignore */
      }
      socket.destroy();
    }
  }

  onModuleDestroy() {
    this.wss?.clients.forEach((client) => {
      try {
        client.close();
      } catch {
        /* ignore */
      }
    });
    this.wss?.close();
  }
}
