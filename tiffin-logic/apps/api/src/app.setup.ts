import { ValidationPipe, type INestApplication } from '@nestjs/common';

/**
 * Global request pipeline, shared by the server and the e2e tests so both run
 * exactly the same validation.
 *  - whitelist + forbidNonWhitelisted: unknown fields are a 400, not ignored.
 *  - transform: DTO classes (and their @Transform normalisers) are applied.
 */
export function configureApp(app: INestApplication): void {
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
}
