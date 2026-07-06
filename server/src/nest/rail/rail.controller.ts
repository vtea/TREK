import { Controller, Get, HttpException, Query, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RateLimitService } from '../auth/rate-limit.service';
import * as rail from '../../services/railScheduleService';

const RL_WINDOW = 15 * 60 * 1000;

/** /api/rail — European rail schedule search via db.transport.rest. */
@Controller('api/rail')
@UseGuards(JwtAuthGuard)
export class RailController {
  constructor(private readonly rl: RateLimitService) {}

  private limit(bucket: string, req: Request, max: number): void {
    if (!this.rl.check(bucket, req.ip || 'unknown', max, RL_WINDOW, Date.now())) {
      throw new HttpException({ error: 'common.tooManyRequestsLater' }, 429);
    }
  }

  private rethrow(err: unknown): never {
    const status = (err as { status?: number }).status || 502;
    const message = err instanceof Error ? err.message : 'Rail provider error';
    throw new HttpException({ error: message }, status);
  }

  @Get('stations/search')
  async stations(
    @Query('q') q: string | undefined,
    @Req() req: Request,
  ) {
    this.limit('rail_stations', req, 120);
    try {
      return await rail.searchStations(q || '');
    } catch (err) { this.rethrow(err); }
  }

  @Get('journeys')
  async journeys(
    @Query('from') from: string | undefined,
    @Query('to') to: string | undefined,
    @Query('date') date: string | undefined,
    @Query('time') time: string | undefined,
    @Req() req: Request,
  ) {
    this.limit('rail_journeys', req, 60);
    try {
      return await rail.searchJourneys({ from: from || '', to: to || '', date: date || '', time });
    } catch (err) { this.rethrow(err); }
  }

  @Get('lookup')
  async lookup(
    @Query('trainNumber') trainNumber: string | undefined,
    @Query('station') station: string | undefined,
    @Query('date') date: string | undefined,
    @Query('time') time: string | undefined,
    @Req() req: Request,
  ) {
    this.limit('rail_lookup', req, 60);
    try {
      return await rail.lookupTrain({
        trainNumber: trainNumber || '',
        station: station || '',
        date: date || '',
        time,
      });
    } catch (err) { this.rethrow(err); }
  }
}
