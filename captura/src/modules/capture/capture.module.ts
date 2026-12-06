import { Module } from '@nestjs/common';
import { AccessTokenGuard } from '../access/infrastructure/guards/access-token.guard';
import { CaptureService } from './application/capture.service';
import { RecordProcessedConsumer } from './application/record-processed.consumer';
import { SessionClosedConsumer } from './application/session-closed.consumer';
import { CaptureScreenshotUseCase } from './application/use-cases/capture-screenshot.use-case';
import { CompleteCaptureUseCase } from './application/use-cases/complete-capture.use-case';
import {
  ARTIFACT_DOWNLOAD_AUDIT,
  DownloadCaptureArtifactUseCase,
  MEDIA_ARTIFACT_CONTENTS,
} from './application/use-cases/download-capture-artifact.use-case';
import { GetCaptureDetailsUseCase } from './application/use-cases/get-capture-details.use-case';
import { GetCapturePreviewUseCase } from './application/use-cases/get-capture-preview.use-case';
import { SendCaptureInputUseCase } from './application/use-cases/send-capture-input.use-case';
import { ListCapturesUseCase } from './application/use-cases/list-captures.use-case';
import { StartCaptureUseCase } from './application/use-cases/start-capture.use-case';
import { AUDIT_TRAIL } from './domain/audit-trail.port';
import { EGRESS_POLICY, MEDIA_SESSIONS } from './domain/media-sessions.port';
import { CAPTURE_REPOSITORY } from './domain/repositories/capture.repository';
import { USERS_DIRECTORY } from './domain/users-directory.port';
import { CaptureController } from './infrastructure/controllers/capture.controller';
import { PrivateNetworkEgressPolicy } from './infrastructure/egress-policy';
import { MediaSessionsClient } from './infrastructure/http/media-sessions.client';
import { UsersDirectoryClient } from './infrastructure/http/users-directory.client';
import { AuditTrailRepositoryImpl } from './infrastructure/repositories/audit-trail.repository.impl';
import { CaptureRepositoryImpl } from './infrastructure/repositories/capture.repository.impl';

@Module({
  controllers: [CaptureController],
  providers: [
    AccessTokenGuard,
    CaptureService,
    StartCaptureUseCase,
    ListCapturesUseCase,
    CaptureScreenshotUseCase,
    GetCapturePreviewUseCase,
    SendCaptureInputUseCase,
    CompleteCaptureUseCase,
    GetCaptureDetailsUseCase,
    DownloadCaptureArtifactUseCase,
    SessionClosedConsumer,
    RecordProcessedConsumer,
    { provide: CAPTURE_REPOSITORY, useClass: CaptureRepositoryImpl },
    { provide: AUDIT_TRAIL, useClass: AuditTrailRepositoryImpl },
    { provide: EGRESS_POLICY, useClass: PrivateNetworkEgressPolicy },
    { provide: USERS_DIRECTORY, useClass: UsersDirectoryClient },
    { provide: MEDIA_SESSIONS, useClass: MediaSessionsClient },
    { provide: MEDIA_ARTIFACT_CONTENTS, useExisting: MEDIA_SESSIONS },
    { provide: ARTIFACT_DOWNLOAD_AUDIT, useExisting: CAPTURE_REPOSITORY },
  ],
})
export class CaptureModule {}
