import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AllExceptionsFilter, RequestIdMiddleware } from './common/index.js';
import { APP_CONFIG, ConfigModule, type AppConfig } from './config/index.js';
import {
  AiModule,
  AuthModule,
  BillingModule,
  GroceryModule,
  HealthModule,
  HouseholdsModule,
  IngredientsModule,
  PantryModule,
  PlansModule,
  ProfilesModule,
  RecipesModule,
} from './modules/index.js';

/**
 * Root module. Each feature lives in its own module under src/modules and owns
 * its controller, service, DTOs and repositories; this file only composes them
 * and installs the cross-cutting pieces (config, rate limiting, error shape,
 * request ids).
 */
@Module({
  imports: [
    ConfigModule,
    ThrottlerModule.forRootAsync({
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) => [{ name: 'default', ttl: config.rateLimit.ttlMs, limit: config.rateLimit.limit }],
    }),
    AuthModule,
    BillingModule,
    GroceryModule,
    HealthModule,
    RecipesModule,
    IngredientsModule,
    HouseholdsModule,
    PlansModule,
    PantryModule,
    ProfilesModule,
    AiModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(RequestIdMiddleware).forRoutes('*');
  }
}
