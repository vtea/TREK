import { Body, Controller, Get, HttpCode, HttpException, Post, Put, UseGuards } from '@nestjs/common';
import type { User } from '../../types';
import { SettingsService } from './settings.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { isMaskedSettingKey } from '../../services/settingsService';
import { MASKED_SETTING_VALUE } from '@trek/shared';

/**
 * /api/settings — per-user key/value preferences.
 *
 * Secrets in list responses are masked. Mapbox/Amap client tokens for map
 * init are available via GET map-credentials (still authenticated).
 */
@Controller('api/settings')
@UseGuards(JwtAuthGuard)
export class SettingsController {
  constructor(private readonly settings: SettingsService) {}

  @Get()
  list(@CurrentUser() user: User) {
    return { settings: this.settings.getUserSettings(user.id) };
  }

  /** Plaintext Mapbox/Amap JS credentials for map SDK init only. */
  @Get('map-credentials')
  mapCredentials(@CurrentUser() user: User) {
    return this.settings.getEffectiveMapCredentials(user.id);
  }

  @Put()
  upsert(@CurrentUser() user: User, @Body() body: { key?: string; value?: unknown }) {
    if (!body.key) {
      throw new HttpException({ error: 'common.keyRequired' }, 400);
    }
    // The client echoes a redacted secret back unchanged — treat as a no-op.
    if (body.value === MASKED_SETTING_VALUE) {
      return { success: true, key: body.key, unchanged: true };
    }
    this.settings.upsertSetting(user.id, body.key, body.value);
    // Never echo plaintext secrets in the response.
    if (isMaskedSettingKey(body.key)) {
      const cleared = body.value === null || body.value === undefined || body.value === '';
      return { success: true, key: body.key, value: cleared ? '' : MASKED_SETTING_VALUE };
    }
    return { success: true, key: body.key, value: body.value };
  }

  @Post('bulk')
  @HttpCode(200) // Express answers bulk with res.json (200), not the POST-default 201.
  bulk(@CurrentUser() user: User, @Body() body: { settings?: unknown }) {
    if (!body.settings || typeof body.settings !== 'object') {
      throw new HttpException({ error: 'common.settingsObjectRequired' }, 400);
    }
    try {
      const updated = this.settings.bulkUpsertSettings(user.id, body.settings as Record<string, unknown>);
      return { success: true, updated };
    } catch (err) {
      console.error('Error saving settings:', err);
      throw new HttpException({ error: 'common.errorSavingSettings' }, 500);
    }
  }
}
