import { Module } from '@nestjs/common';
import { LlmParseService } from './llm-parse.service';
import { LlmLocalService } from './llm-local.service';
import { LlmLocalController } from './llm-local.controller';
import { LlmTestService } from './llm-test.service';
import { LlmTestController } from './llm-test.controller';

/** Provides the LLM booking-import fallback; imported by BookingImportModule. */
@Module({
  controllers: [LlmLocalController, LlmTestController],
  providers: [LlmParseService, LlmLocalService, LlmTestService],
  exports: [LlmParseService],
})
export class LlmParseModule {}
