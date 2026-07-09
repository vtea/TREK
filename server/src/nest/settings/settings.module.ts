import { Module } from '@nestjs/common';
import { SettingsController } from './settings.controller';
import { SettingsService } from './settings.service';
import { AiPlanningMcpController } from './ai-planning-mcp.controller';
import { AuthModule } from '../auth/auth.module';
import { RateLimitService } from '../auth/rate-limit.service';

@Module({
  imports: [AuthModule],
  controllers: [SettingsController, AiPlanningMcpController],
  providers: [SettingsService, RateLimitService],
})
export class SettingsModule {}
