import { Inject, Injectable } from '@nestjs/common';
import { BRIEFING_PREFERENCE_REPOSITORY } from '../../database/tokens';
import type {
  BriefingPreferencesInput,
  BriefingPreferencesRow,
  IBriefingPreferenceRepository,
} from '@atlas/database';

/**
 * APP-24E-R2 — briefing presentation preferences.
 * Settings only; this service never touches scores, signals or financial data.
 */
@Injectable()
export class BriefingPreferencesService {
  constructor(
    @Inject(BRIEFING_PREFERENCE_REPOSITORY)
    private readonly repository: IBriefingPreferenceRepository,
  ) {}

  async get(userId: string): Promise<BriefingPreferencesRow> {
    return this.repository.get(userId);
  }

  async update(userId: string, input: BriefingPreferencesInput): Promise<BriefingPreferencesRow> {
    return this.repository.save(userId, input);
  }
}
