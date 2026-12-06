import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { configureApp } from './app.setup.js';
import { AppModule } from './app.module.js';
import { APP_CONFIG, describeConfig, loadDotEnv, type AppConfig } from './config/index.js';

/**
 * Tiffin Logic API bootstrap.
 * - Security headers (helmet) and an explicit CORS allow-list from config.
 * - A bounded JSON body (fridge photos are the largest legitimate payload).
 * - Graceful shutdown on SIGTERM/SIGINT so in-flight requests finish on deploys.
 * - AI/payment keys stay server-side (spec: keys never ship inside the app).
 */
async function bootstrap(): Promise<void> {
  loadDotEnv();
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bodyParser: false });
  const config = app.get<AppConfig>(APP_CONFIG);
  const logger = new Logger('Bootstrap');

  app.useBodyParser('json', { limit: config.bodyLimit });
  app.use(helmet());
  app.enableCors({
    origin: config.corsOrigins,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id'],
    exposedHeaders: ['X-Request-Id'],
    maxAge: 600,
  });
  // Behind one proxy (Render, Fly, a load balancer) the client IP is in
  // X-Forwarded-For; rate limiting must key on that, not on the proxy.
  if (config.env === 'production') app.set('trust proxy', 1);
  app.disable('x-powered-by');
  configureApp(app);
  app.enableShutdownHooks();

  describeConfig(config);
  await app.listen(config.port, '0.0.0.0');
  logger.log(`Tiffin Logic API listening on http://0.0.0.0:${config.port} (${config.env})`);
}

bootstrap().catch((error: unknown) => {
  // A config error or a port clash must stop the process with a clear reason.
  // eslint-disable-next-line no-console
  console.error('Failed to start Tiffin Logic API:', error);
  process.exit(1);
});
