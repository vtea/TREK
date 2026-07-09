import {
  Body,
  Controller,
  Get,
  HttpException,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import type { User } from '../../types';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { RateLimitService } from '../auth/rate-limit.service';
import { travelPlanChatRequestSchema } from '@trek/shared';
import { TravelPlanChatService } from './travel-plan-chat.service';
import { TravelPlanConfirmService } from './travel-plan-confirm.service';
import { formatLlmErrorEvent } from '../collab-ai/collab-ai-errors';
import { isTravelPlanAiEnabled } from '../../services/adminService';
import { resolveLlmConfig } from '../llm-parse/llm-config.resolver';
import { hasEnabledMcpServer } from '../../services/aiPlanningMcpService';

const RL_WINDOW = 60 * 1000;
const RL_CHAT_MAX = 10;
const RL_CONFIRM_MAX = 5;

@Controller('api/travel-plan')
@UseGuards(JwtAuthGuard)
export class TravelPlanController {
  constructor(
    private readonly chatService: TravelPlanChatService,
    private readonly confirmSvc: TravelPlanConfirmService,
    private readonly rl: RateLimitService,
  ) {}

  @Get('available')
  available(@CurrentUser() user: User) {
    const llmConfigured = resolveLlmConfig(user.id) !== null;
    return {
      enabled: isTravelPlanAiEnabled(),
      configured: isTravelPlanAiEnabled() && llmConfigured && hasEnabledMcpServer(user.id),
      llmConfigured,
      mcpConfigured: hasEnabledMcpServer(user.id),
    };
  }

  @Post('chat')
  async chat(
    @CurrentUser() user: User,
    @Body() body: unknown,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    const parsed = travelPlanChatRequestSchema.safeParse(body);
    if (!parsed.success) throw new HttpException({ error: 'common.invalidRequest' }, 400);

    if (!this.chatService.isAvailable(user.id)) {
      throw new HttpException({ error: 'travelPlan.notConfigured' }, 503);
    }

    const bucket = `travel_plan_${user.id}`;
    if (!this.rl.check(bucket, String(user.id), RL_CHAT_MAX, RL_WINDOW, Date.now())) {
      throw new HttpException({ error: 'common.tooManyRequestsLater' }, 429);
    }

    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');

    const abortController = new AbortController();
    const onClose = () => abortController.abort();
    req.on('close', onClose);

    const write = (event: unknown) => {
      if (res.writableEnded) return;
      res.write(`data: ${JSON.stringify(event)}\n\n`);
    };

    try {
      for await (const event of this.chatService.streamChat(user.id, parsed.data, abortController.signal)) {
        write(event);
      }
    } catch (err) {
      if (!abortController.signal.aborted) {
        write(formatLlmErrorEvent(err, 'travel-plan chatStream'));
      }
    } finally {
      req.off('close', onClose);
      res.end();
    }
  }

  @Post('confirm')
  async confirm(@CurrentUser() user: User, @Body() body: unknown) {
    const bucket = `travel_plan_confirm_${user.id}`;
    if (!this.rl.check(bucket, String(user.id), RL_CONFIRM_MAX, RL_WINDOW, Date.now())) {
      throw new HttpException({ error: 'common.tooManyRequestsLater' }, 429);
    }
    try {
      const result = await this.confirmSvc.confirm(user.id, body);
      if (result.tripId == null && result.duplicateWarning) {
        throw new HttpException({
          error: result.duplicateWarning,
          duplicateWarning: result.duplicateWarning,
        }, 409);
      }
      return result;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'common.error';
      if (err instanceof HttpException) throw err;
      throw new HttpException({ error: msg }, 400);
    }
  }
}
