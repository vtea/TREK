import { Module } from '@nestjs/common';
import { AviationController } from './aviation.controller';
import { RateLimitService } from '../auth/rate-limit.service';

@Module({
  controllers: [AviationController],
  providers: [RateLimitService],
})
export class AviationModule {}
