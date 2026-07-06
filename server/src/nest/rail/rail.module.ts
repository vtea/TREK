import { Module } from '@nestjs/common';
import { RailController } from './rail.controller';
import { RateLimitService } from '../auth/rate-limit.service';

@Module({
  controllers: [RailController],
  providers: [RateLimitService],
})
export class RailModule {}
