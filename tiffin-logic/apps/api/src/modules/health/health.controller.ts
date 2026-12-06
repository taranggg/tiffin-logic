import { Controller, Get } from '@nestjs/common';
import { loadConfig } from '../config/app-config.js';

@Controller('health')
export class HealthController {
  @Get()
  check() {
    const config = loadConfig();
    return {
      status: 'ok',
      service: 'tiffin-logic-api',
      engine: '@tiffin-logic/planner-engine@0.1.0',
      persistence: config.supabase ? 'supabase' : 'memory',
      timestamp: new Date().toISOString(),
    };
  }
}
