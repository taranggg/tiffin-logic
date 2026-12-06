import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';

/**
 * Tiffin Logic API bootstrap.
 * - ValidationPipe: planner-form DTOs are validated (400 on bad input).
 * - CORS: the Expo web build calls this API from the browser.
 * - AI/payment keys stay server-side (spec: keys never ship inside the app).
 */
async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableCors();
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  const port = Number(process.env.PORT ?? 3001);
  await app.listen(port, '0.0.0.0');
  // eslint-disable-next-line no-console
  console.log(`Tiffin Logic API listening on http://0.0.0.0:${port}`);
}
bootstrap();
