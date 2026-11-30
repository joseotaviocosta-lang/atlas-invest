import { Module } from '@nestjs/common';
import { BriefingPreferencesService } from '../../application/briefing/briefing-preferences.service';
import { BriefingPreferencesController } from './briefing-preferences.controller';

@Module({
  controllers: [BriefingPreferencesController],
  providers: [BriefingPreferencesService],
})
export class BriefingModule {}
