import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AdminGuard } from '../auth/admin.guard';
import { LlmTestService } from './llm-test.service';

@Controller('api/admin/llm')
@UseGuards(JwtAuthGuard, AdminGuard)
export class LlmTestController {
  constructor(private readonly test: LlmTestService) {}

  @Post('test')
  testConnection(@Body() body: {
    provider?: string;
    model?: string;
    baseUrl?: string;
    apiKey?: string;
    maxTokens?: number;
  }) {
    return this.test.test(body);
  }
}
