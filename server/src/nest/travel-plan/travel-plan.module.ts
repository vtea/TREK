import { Module } from '@nestjs/common';
import { TravelPlanController } from './travel-plan.controller';
import { TravelPlanChatService } from './travel-plan-chat.service';
import { TravelPlanConfirmService } from './travel-plan-confirm.service';
import { RateLimitService } from '../auth/rate-limit.service';

@Module({
  controllers: [TravelPlanController],
  providers: [TravelPlanChatService, TravelPlanConfirmService, RateLimitService],
})
export class TravelPlanModule {}
