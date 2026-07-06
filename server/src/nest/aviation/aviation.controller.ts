import { Controller, Get, HttpException, Query, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RateLimitService } from '../auth/rate-limit.service';
import * as aviation from '../../services/aviationService';

const RL_WINDOW = 15 * 60 * 1000;

/** /api/aviation — OpenSky flight lookup/search proxied through TREK. */
@Controller('api/aviation')
@UseGuards(JwtAuthGuard)
export class AviationController {
  constructor(private readonly rl: RateLimitService) {}

  private limit(bucket: string, req: Request, max: number): void {
    if (!this.rl.check(bucket, req.ip || 'unknown', max, RL_WINDOW, Date.now())) {
      throw new HttpException({ error: 'common.tooManyRequestsLater' }, 429);
    }
  }

  private rethrow(err: unknown): never {
    const status = (err as { status?: number }).status || 502;
    const msg = err instanceof Error ? err.message : '';
    const error = msg.startsWith('aviation.') || msg.startsWith('common.') ? msg : 'aviation.providerError';
    throw new HttpException({ error }, status);
  }

  @Get('lookup')
  async lookup(
    @Query('callsign') callsign: string | undefined,
    @Query('date') date: string | undefined,
    @Req() req: Request,
  ) {
    this.limit('aviation_lookup', req, 30);
    try {
      return await aviation.lookupFlight(callsign || '', date || '');
    } catch (err) { this.rethrow(err); }
  }

  @Get('search')
  async search(
    @Query('from') from: string | undefined,
    @Query('to') to: string | undefined,
    @Query('date') date: string | undefined,
    @Query('time') time: string | undefined,
    @Req() req: Request,
  ) {
    this.limit('aviation_search', req, 30);
    try {
      return await aviation.searchFlights({ from: from || '', to: to || '', date: date || '', time });
    } catch (err) { this.rethrow(err); }
  }
}
