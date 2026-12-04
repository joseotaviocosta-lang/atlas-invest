import { Module } from '@nestjs/common';
import { RadarSavedViewService } from '../../application/radar/radar-saved-view.service';
import { RadarViewsController } from './radar-views.controller';

@Module({
  controllers: [RadarViewsController],
  providers: [RadarSavedViewService],
})
export class RadarModule {}
