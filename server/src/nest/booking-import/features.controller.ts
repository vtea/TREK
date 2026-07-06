import { Controller, Get, UseGuards } from '@nestjs/common';
import type { User } from '../../types';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { KitineraryExtractorService } from './kitinerary-extractor.service';
import { isAddonEnabled, isCollabAiEnabled } from '../../services/adminService';
import { ADDON_IDS } from '../../addons';
import { resolveLlmConfig } from '../llm-parse/llm-config.resolver';

/** Exposes server feature flags consumed by the frontend to show/hide optional UI. */
@Controller('api/health')
export class FeaturesController {
  constructor(private readonly extractor: KitineraryExtractorService) {}

  @Get('features')
  features() {
    return {
      bookingImport: this.extractor.isAvailable(),
      // Addon-level flag (per-user config availability is reported per-file in
      // the preview response). Drives whether the client shows AI affordances.
      aiParsing: isAddonEnabled(ADDON_IDS.LLM_PARSING),
      collabAi: isCollabAiEnabled(),
    };
  }

  /** Per-user feature flags — includes whether LLM config resolves for this user. */
  @Get('features/me')
  @UseGuards(JwtAuthGuard)
  featuresForUser(@CurrentUser() user: User) {
    const llmConfigured = resolveLlmConfig(user.id) !== null;
    return {
      collabAi: isCollabAiEnabled(),
      collabAiConfigured: isCollabAiEnabled() && llmConfigured,
      aiParsingConfigured: isAddonEnabled(ADDON_IDS.LLM_PARSING) && llmConfigured,
    };
  }
}
