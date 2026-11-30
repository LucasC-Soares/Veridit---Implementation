import { Module } from '@nestjs/common';
import { MessagingModule } from '../../shared/infrastructure/messaging/messaging.module';
import { CaptureSessionManager } from './application/capture-session.manager';
import { MediaService } from './application/media.service';
import { EGRESS_POLICY } from './domain/egress-policy.port';
import { EGRESS_PROXY } from './domain/egress-proxy.port';
import { EVIDENCE_ARTIFACTS_REPOSITORY } from './domain/evidence-artifacts.repository';
import { PrivateNetworkEgressPolicy } from './infrastructure/egress-policy';
import { PolicyEnforcingEgressProxy } from './infrastructure/egress-proxy';
import { EvidenceArtifactsRepositoryImpl } from './infrastructure/evidence-artifacts.repository.impl';
import { InternalArtifactsController } from './infrastructure/internal-artifacts.controller';
import { InternalSessionsController } from './infrastructure/internal-sessions.controller';
import { InternalTokenGuard } from './infrastructure/internal-token.guard';

@Module({
  imports: [MessagingModule],
  controllers: [InternalSessionsController, InternalArtifactsController],
  providers: [
    InternalTokenGuard,
    MediaService,
    CaptureSessionManager,
    PrivateNetworkEgressPolicy,
    { provide: EGRESS_POLICY, useExisting: PrivateNetworkEgressPolicy },
    { provide: EGRESS_PROXY, useClass: PolicyEnforcingEgressProxy },
    {
      provide: EVIDENCE_ARTIFACTS_REPOSITORY,
      useClass: EvidenceArtifactsRepositoryImpl,
    },
  ],
})
export class MediaModule {}
