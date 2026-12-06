import { Module } from '@nestjs/common';
import { MessagingModule } from '../../shared/infrastructure/messaging/messaging.module';
import { CaptureSessionManager } from './application/capture-session.manager';
import { MediaService } from './application/media.service';
import { PostprocessingConsumer } from './application/postprocessing.consumer';
import {
  RECORD_ARCHIVE_ARTIFACTS,
  RecordArchiveService,
} from './application/record-archive.service';
import {
  RECORD_REPORT_TEMPLATE,
  RecordReportService,
} from './application/record-report.service';
import { EGRESS_POLICY } from './domain/egress-policy.port';
import { EGRESS_PROXY } from './domain/egress-proxy.port';
import { EVIDENCE_ARTIFACTS_REPOSITORY } from './domain/evidence-artifacts.repository';
import { USERS_DIRECTORY } from './domain/users-directory.port';
import { PrivateNetworkEgressPolicy } from './infrastructure/egress-policy';
import { PolicyEnforcingEgressProxy } from './infrastructure/egress-proxy';
import { EvidenceArtifactsRepositoryImpl } from './infrastructure/evidence-artifacts.repository.impl';
import { UsersDirectoryClient } from './infrastructure/http/users-directory.client';
import { InternalArtifactsController } from './infrastructure/internal-artifacts.controller';
import { InternalSessionsController } from './infrastructure/internal-sessions.controller';
import { InternalTokenGuard } from './infrastructure/internal-token.guard';
import { RecordReportHtmlTemplate } from './infrastructure/templates/record-report.template';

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
    {
      provide: RECORD_ARCHIVE_ARTIFACTS,
      useExisting: EVIDENCE_ARTIFACTS_REPOSITORY,
    },
    RecordReportService,
    RecordArchiveService,
    PostprocessingConsumer,
    { provide: USERS_DIRECTORY, useClass: UsersDirectoryClient },
    { provide: RECORD_REPORT_TEMPLATE, useClass: RecordReportHtmlTemplate },
  ],
})
export class MediaModule {}
