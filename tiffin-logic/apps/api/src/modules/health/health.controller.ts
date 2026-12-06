import { Controller, Get, Inject } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { APP_CONFIG, type AppConfig } from '../../config/index.js';

const STARTED_AT = Date.now();

/**
 * Liveness probe for load balancers and uptime checks. Cheap on purpose: it
 * never touches the database, so a slow Supabase cannot make the process look
 * dead and get it restarted in a loop.
 */
@Controller('health')
@SkipThrottle()
export class HealthController {
  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  @Get()
  check() {
    return {
      status: 'ok',
      service: 'tiffin-logic-api',
      persistence: this.config.supabase ? 'supabase' : 'memory',
      ai: this.config.ai ? 'model' : 'rules',
      uptime_s: Math.round((Date.now() - STARTED_AT) / 1000),
      timestamp: new Date().toISOString(),
    };
  }
}
