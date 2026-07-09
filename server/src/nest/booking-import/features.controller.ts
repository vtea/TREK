import { Controller, Get, UseGuards } from '@nestjs/common';
import type { User } from '../../types';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { KitineraryExtractorService } from './kitinerary-extractor.service';
import { isAddonEnabled, isCollabAiEnabled, isTravelPlanAiEnabled } from '../../services/adminService';
import { ADDON_IDS } from '../../addons';
import { resolveLlmConfig } from '../llm-parse/llm-config.resolver';
import { hasEnabledMcpServer } from '../../services/aiPlanningMcpService';

/** Exposes server feature flags consumed by the frontend to show/hide optional UI. */
@Controller('api/health')
export class FeaturesController {
  constructor(private readonly extractor: KitineraryExtractorService) {}

  @Get('features')
  features() {
    return {
      bookingImport: this.extractor.isAvailable(),
      aiParsing: isAddonEnabled(ADDON_IDS.LLM_PARSING),
      collabAi: isCollabAiEnabled(),
      travelPlanAi: isTravelPlanAiEnabled(),
    };
  }

  @Get('features/me')
  @UseGuards(JwtAuthGuard)
  featuresForUser(@CurrentUser() user: User) {
    const llmConfigured = resolveLlmConfig(user.id) !== null;
    const mcpConfigured = hasEnabledMcpServer(user.id);
    return {
      collabAi: isCollabAiEnabled(),
      collabAiConfigured: isCollabAiEnabled() && llmConfigured,
      aiParsingConfigured: isAddonEnabled(ADDON_IDS.LLM_PARSING) && llmConfigured,
      travelPlanAi: isTravelPlanAiEnabled(),
      travelPlanAiConfigured: isTravelPlanAiEnabled() && llmConfigured && mcpConfigured,
      aiPlanningMcpConfigured: mcpConfigured,
    };
  }
}
