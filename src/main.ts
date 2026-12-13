import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { NestExpressApplication } from '@nestjs/platform-express';
import { CallHandler, ExecutionContext, NestInterceptor } from '@nestjs/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { WinstonModule } from 'nest-winston';
import * as winston from 'winston';
import 'winston-daily-rotate-file';
import { LoggingInterceptor } from 'common/logging.interceptor';
import { existsSync } from 'fs';
import { join } from 'path';

function shiftDates(value: unknown): unknown {
  if (value instanceof Date) {
    return new Date(value.getTime() + 2 * 3600 * 1000);
  }
  if (Array.isArray(value)) return value.map(shiftDates);
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([k, v]) => [
        k,
        shiftDates(v),
      ]),
    );
  }
  return value;
}

class Tz2Interceptor implements NestInterceptor {
  intercept(
    _context: ExecutionContext,
    next: CallHandler,
  ): Observable<unknown> {
    return next.handle().pipe(map(shiftDates));
  }
}

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: WinstonModule.createLogger({
      transports: [
        new winston.transports.DailyRotateFile({
          dirname: 'logs',
          filename: 'app-%DATE%.log',
          datePattern: 'YYYY-MM-DD',
          level: 'info',
          maxFiles: '15d',
          auditFile: 'logs/rotate.json',
          zippedArchive: true,
        }),
        new winston.transports.DailyRotateFile({
          dirname: 'logs',
          filename: 'app-%DATE%.log',
          datePattern: 'YYYY-MM-DD',
          level: 'error',
          maxFiles: '30d',
          auditFile: 'logs/rotate.json',
          zippedArchive: true,
        }),
        new winston.transports.Console({
          format: winston.format.combine(
            winston.format.colorize(),
            winston.format.simple(),
          ),
        }),
      ],
      format: winston.format.combine(
        winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
        winston.format.json(),
      ),
    }),
  });

  app.enableCors({
    origin: true,
    credentials: true,
    methods: ['GET', 'HEAD', 'PUT', 'PATCH', 'POST', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Accept'],
  });

  const frontendDist = join(process.cwd(), 'frontend', 'dist');
  if (existsSync(frontendDist)) {
    app.useStaticAssets(frontendDist);
  }

  app.useGlobalInterceptors(new LoggingInterceptor());

  const config = new DocumentBuilder()
    .setTitle('nestjs-postgres-ai API')
    .setDescription(
      'NestJS port of the FastAPI + PostgreSQL + AI service (users, devices, roles, events, news, AI).',
    )
    .setVersion('1.0')
    .addBearerAuth({
      type: 'http',
      scheme: 'bearer',
      bearerFormat: 'JWT',
      in: 'header',
    })
    .build();

  const document = SwaggerModule.createDocument(app, config);
  document.security = [{ bearer: [] }];
  SwaggerModule.setup('docs', app, document, {
    swaggerOptions: {
      persistAuthorization: true,
      defaultModelsExpandDepth: -1,
    },
  });
  app.useGlobalInterceptors(new Tz2Interceptor());

  // SPA fallback: browser navigation to a client-side route serves index.html.
  // API calls (Accept: application/json) and Swagger keep going to Nest.
  // Registered before init so it sits ahead of Nest's own not-found handler.
  const apiPrefixes = [
    '/auth',
    '/users',
    '/devices',
    '/roles',
    '/events',
    '/ai',
    '/news',
    '/docs',
    '/docs-json',
    '/redoc',
  ];
  app.use((req: any, res: any, next: any) => {
    if (req.method !== 'GET') return next();
    const path = String(req.path ?? '/');
    if (
      apiPrefixes.some(
        (prefix) => path === prefix || path.startsWith(`${prefix}/`),
      )
    ) {
      return next();
    }
    const accept = String(req.headers?.accept ?? '');
    if (!accept.includes('text/html')) return next();
    const index = join(frontendDist, 'index.html');
    if (existsSync(index)) return res.sendFile(index);
    return next();
  });

  await app.listen(process.env.PORT ?? 3000);
}
void bootstrap();
