import { Module } from '@nestjs/common';
import { ApplicationModule } from '../../application';
import { AttentionSignalsController } from './attention-signals.controller';

@Module({
  imports: [ApplicationModule],
  controllers: [AttentionSignalsController],
})
export class AttentionSignalsModule {}
