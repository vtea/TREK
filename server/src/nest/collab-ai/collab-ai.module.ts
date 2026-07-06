import { Module } from '@nestjs/common';
import { CollabModule } from '../collab/collab.module';
import { RateLimitService } from '../auth/rate-limit.service';
import { CollabAiController } from './collab-ai.controller';
import { CollabAiService } from './collab-ai.service';

@Module({
  imports: [CollabModule],
  controllers: [CollabAiController],
  providers: [CollabAiService, RateLimitService],
  exports: [CollabAiService],
})
export class CollabAiModule {}
