import { Module } from '@nestjs/common';
import { ApplicationModule } from '../../application';
import { DocumentaryEvidenceController } from './documentary-evidence.controller';

@Module({
  imports: [ApplicationModule],
  controllers: [DocumentaryEvidenceController],
})
export class DocumentaryEvidenceModule {}
