import { Module } from '@nestjs/common';
import { AccessTokenGuard } from '../access/infrastructure/guards/access-token.guard';
import { MediaService } from './application/media.service';
import { EGRESS_POLICY } from './domain/egress-policy.port';
import { EVIDENCE_ARTIFACTS_REPOSITORY } from './domain/evidence-artifacts.repository';
import { PrivateNetworkEgressPolicy } from './infrastructure/egress-policy';
import { EvidenceArtifactsRepositoryImpl } from './infrastructure/evidence-artifacts.repository.impl';
import { MediaController } from './infrastructure/media.controller';

@Module({
  controllers: [MediaController],
  providers: [
    AccessTokenGuard,
    MediaService,
    PrivateNetworkEgressPolicy,
    { provide: EGRESS_POLICY, useExisting: PrivateNetworkEgressPolicy },
    {
      provide: EVIDENCE_ARTIFACTS_REPOSITORY,
      useClass: EvidenceArtifactsRepositoryImpl,
    },
  ],
})
export class MediaModule {}
