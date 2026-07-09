import {
  Body,
  Controller,
  Headers,
  HttpException,
  Param,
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
import { CollabService } from '../collab/collab.service';
import { CollabAiService } from './collab-ai.service';
import { formatLlmErrorEvent } from './collab-ai-errors';
import { collabAiChatRequestSchema } from '@trek/shared';

const RL_WINDOW = 60 * 1000;
const RL_MAX = 10;

@Controller('api/trips/:tripId/collab/ai')
@UseGuards(JwtAuthGuard)
export class CollabAiController {
  constructor(
    private readonly collab: CollabService,
    private readonly ai: CollabAiService,
    private readonly rl: RateLimitService,
  ) {}

  @Post('chat')
  async chat(
    @CurrentUser() user: User,
    @Param('tripId') tripId: string,
    @Body() body: unknown,
    @Headers('x-socket-id') socketId: string | undefined,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    const trip = this.collab.verifyTripAccess(tripId, user.id);
    if (!trip) throw new HttpException({ error: 'common.tripNotFound' }, 404);
    if (!this.collab.canEdit(trip, user)) throw new HttpException({ error: 'common.noPermission' }, 403);

    const parsed = collabAiChatRequestSchema.safeParse(body);
    if (!parsed.success) throw new HttpException({ error: 'common.invalidRequest' }, 400);

    if (!this.ai.isAvailable(user.id)) {
      throw new HttpException({ error: 'collab.ai.notConfigured' }, 503);
    }

    const bucket = `collab_ai_${user.id}_${tripId}`;
    if (!this.rl.check(bucket, String(user.id), RL_MAX, RL_WINDOW, Date.now())) {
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
      for await (const event of this.ai.chatStream(Number(tripId), user.id, parsed.data, abortController.signal)) {
        write(event);
        if (event.type === 'done') {
          const vis = parsed.data.visibility;
          if (vis === 'team') {
            this.collab.broadcast(tripId, 'collab:message:created', { message: event.userMessage }, socketId);
            this.collab.broadcast(tripId, 'collab:message:created', { message: event.aiMessage }, socketId);
          }
        }
      }
    } catch (err) {
      if (!abortController.signal.aborted) {
        write(formatLlmErrorEvent(err, 'controller chatStream'));
      }
    } finally {
      req.off('close', onClose);
      res.end();
    }
  }
}
