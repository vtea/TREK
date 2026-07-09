import { Injectable } from '@nestjs/common';
import {
  travelPlanConfirmRequestSchema,
  validateTrekPlanBusinessRules,
} from '@trek/shared';
import { isDemoUser } from '../../services/authService';
import { resolveLlmConfig } from '../llm-parse/llm-config.resolver';
import { isTravelPlanAiEnabled } from '../../services/adminService';
import {
  findDuplicateTripTitle,
  importTrekPlan,
} from '../../services/trekPlanImportService';
import { getUserSettings } from '../../services/settingsService';

@Injectable()
export class TravelPlanConfirmService {
  isAvailable(userId: number): boolean {
    return isTravelPlanAiEnabled() && resolveLlmConfig(userId) !== null;
  }

  async confirm(userId: number, body: unknown) {
    if (isDemoUser(userId)) throw new Error('common.demoUploadsDisabled');
    if (!this.isAvailable(userId)) throw new Error('travelPlan.notConfigured');

    const parsed = travelPlanConfirmRequestSchema.safeParse(body);
    if (!parsed.success) throw new Error('common.invalidRequest');

    const biz = validateTrekPlanBusinessRules(parsed.data.plan);
    if (biz) throw new Error(biz);

    let duplicateWarning: string | undefined;
    if (findDuplicateTripTitle(userId, parsed.data.plan.trip.title)) {
      duplicateWarning = 'travelPlan.duplicateTitle';
      if (!parsed.data.duplicateAcknowledged) {
        return { duplicateWarning, tripId: null, trip: null, warnings: [] };
      }
    }

    const settings = getUserSettings(userId);
    const currency = parsed.data.plan.trip.currency || (settings.default_currency as string);
    const plan = {
      ...parsed.data.plan,
      trip: { ...parsed.data.plan.trip, currency: currency || parsed.data.plan.trip.currency },
    };
    if (!plan.trip.currency) throw new Error('travelPlan.error.currencyRequired');

    const result = await importTrekPlan(userId, plan, parsed.data.reminder_days);
    return {
      tripId: result.tripId,
      trip: result.trip,
      warnings: result.warnings,
      duplicateWarning,
    };
  }
}
