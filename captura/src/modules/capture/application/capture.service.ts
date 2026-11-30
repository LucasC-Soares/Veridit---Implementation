import {
  BadGatewayException,
  ConflictException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ObservabilityService } from '../../../shared/infrastructure/observability/observability.service';
import {
  ContentRecord,
  RECORD_STATUS,
} from '../domain/entities/content-record.entity';
import {
  CaptureInput,
  CapturedScreenshot,
  EGRESS_POLICY,
  EgressPolicy,
  MEDIA_SESSIONS,
  MediaRequestFailure,
  MediaSessionMetadata,
  MediaSessionOpening,
  MediaSessions,
  RecordArtifact,
} from '../domain/media-sessions.port';
import {
  CAPTURE_REPOSITORY,
  CaptureRepository,
  ListedCaptureRecords,
} from '../domain/repositories/capture.repository';
import {
  USERS_DIRECTORY,
  UsersDirectory,
} from '../domain/users-directory.port';

type FailedMediaSessionOpening = Extract<
  MediaSessionOpening,
  { isOpen: false }
>;

export interface ClosedCaptureSession {
  recordId: number;
  closedAt: Date;
  failureReasonWithoutScreenshots: string;
  correlationId: string;
}

export interface CaptureRecordWithArtifacts {
  record: ContentRecord;
  artifacts: RecordArtifact[];
}

const CAPTURE_ALREADY_CLOSED_MESSAGE =
  'A captura deste registro já foi encerrada.';
const NO_SCREENSHOTS_MESSAGE = 'Capture ao menos uma tela antes de concluir';

@Injectable()
export class CaptureService {
  constructor(
    @Inject(CAPTURE_REPOSITORY) private readonly repository: CaptureRepository,
    @Inject(EGRESS_POLICY) private readonly egressPolicy: EgressPolicy,
    @Inject(USERS_DIRECTORY) private readonly usersDirectory: UsersDirectory,
    @Inject(MEDIA_SESSIONS) private readonly mediaSessions: MediaSessions,
    private readonly observability: ObservabilityService,
  ) {}

  async start(
    userId: number,
    title: string,
    siteUrl: string,
  ): Promise<ContentRecord> {
    await this.egressPolicy.validate(siteUrl);
    const newRecord = new ContentRecord(0, userId, title, siteUrl);
    newRecord.responsibleName = await this.usersDirectory.findName(userId);
    newRecord.startedAt = new Date();

    const correlationId = this.observability.correlationId();
    const record = await this.repository.startWithCreditDebit(
      newRecord,
      correlationId,
    );
    if (!record) {
      throw new HttpException(
        'Saldo de créditos insuficiente',
        HttpStatus.PAYMENT_REQUIRED,
      );
    }

    const opening = await this.mediaSessions.open(record.id, record.siteUrl);
    if (!opening.isOpen) {
      await this.failWithCreditRefund(record, opening, correlationId);
      throw this.mediaFailureError(opening);
    }
    return this.saveSessionMetadata(record, opening.metadata);
  }

  async list(
    userId: number,
    page: number,
    limit: number,
  ): Promise<ListedCaptureRecords> {
    const recordsBeforePage = (page - 1) * limit;
    return this.repository.listPageByUser(userId, {
      offset: recordsBeforePage,
      limit,
    });
  }

  async get(userId: number, id: number) {
    const record = await this.repository.findById(id);
    if (record?.userId !== userId) {
      throw new NotFoundException('Registro não encontrado.');
    }
    return record;
  }

  async getWithArtifacts(
    userId: number,
    id: number,
  ): Promise<CaptureRecordWithArtifacts> {
    const record = await this.get(userId, id);
    const listing = await this.mediaSessions.listArtifacts(record.id);
    if (!listing.isListed) {
      throw this.mediaFailureError(listing);
    }
    return { record, artifacts: listing.artifacts };
  }

  async captureScreenshot(
    userId: number,
    id: number,
  ): Promise<CapturedScreenshot> {
    const record = await this.findOwnRecordInProgress(userId, id);
    const capture = await this.mediaSessions.captureScreenshot(record.id);
    if (!capture.isCaptured) {
      throw this.mediaFailureError(capture);
    }
    return capture.screenshot;
  }

  async preview(userId: number, id: number): Promise<Buffer> {
    const record = await this.findOwnRecordInProgress(userId, id);
    const preview = await this.mediaSessions.preview(record.id);
    if (!preview.isAvailable) {
      throw this.mediaFailureError(preview);
    }
    return preview.jpeg;
  }

  async sendInput(
    userId: number,
    id: number,
    input: CaptureInput,
  ): Promise<void> {
    const record = await this.findOwnRecordInProgress(userId, id);
    const sending = await this.mediaSessions.sendInput(record.id, input);
    if (!sending.isApplied) {
      throw this.mediaFailureError(sending);
    }
  }

  async complete(userId: number, id: number): Promise<ContentRecord> {
    const record = await this.findOwnRecordInProgress(userId, id);
    const hasScreenshots = await this.repository.hasScreenshots(record.id);
    if (!hasScreenshots) {
      throw new UnprocessableEntityException(NO_SCREENSHOTS_MESSAGE);
    }

    const recipientEmail = await this.usersDirectory.findEmail(userId);
    const closing = await this.mediaSessions.close(record.id);
    if (!closing.isClosed) {
      throw this.mediaFailureError(closing);
    }

    const completedRecord = await this.repository.completeForPostProcessing({
      recordId: record.id,
      finishedAt: new Date(),
      recipientEmail,
      correlationId: this.observability.correlationId(),
    });
    if (!completedRecord) {
      throw new ConflictException(CAPTURE_ALREADY_CLOSED_MESSAGE);
    }
    return completedRecord;
  }

  async concludeClosedSession(
    closedSession: ClosedCaptureSession,
  ): Promise<void> {
    const record = await this.repository.findById(closedSession.recordId);
    if (record?.status !== RECORD_STATUS.IN_PROGRESS) {
      return;
    }

    const recipientEmail = await this.usersDirectory.findEmail(record.userId);
    const hasScreenshots = await this.repository.hasScreenshots(record.id);
    if (hasScreenshots) {
      await this.repository.completeForPostProcessing({
        recordId: record.id,
        finishedAt: closedSession.closedAt,
        recipientEmail,
        correlationId: closedSession.correlationId,
      });
      return;
    }

    await this.repository.failWithCreditRefundAndEmail({
      recordId: record.id,
      failureReason: closedSession.failureReasonWithoutScreenshots,
      recipientEmail,
      correlationId: closedSession.correlationId,
    });
  }

  private async findOwnRecordInProgress(
    userId: number,
    id: number,
  ): Promise<ContentRecord> {
    const record = await this.get(userId, id);
    if (record.status !== RECORD_STATUS.IN_PROGRESS) {
      throw new ConflictException(CAPTURE_ALREADY_CLOSED_MESSAGE);
    }
    return record;
  }

  private async failWithCreditRefund(
    record: ContentRecord,
    failedOpening: FailedMediaSessionOpening,
    correlationId: string,
  ): Promise<void> {
    await this.repository.failWithCreditRefund(
      record.id,
      failedOpening.failureReason,
      correlationId,
    );
    this.observability.error('Falha ao abrir a sessão de captura.', {
      recordId: record.id,
      reason: failedOpening.failureReason,
      correlationId,
    });
  }

  private mediaFailureError(failure: MediaRequestFailure): HttpException {
    if (failure.isMediaUnavailable) {
      return new ServiceUnavailableException(failure.failureReason);
    }
    return new BadGatewayException(failure.failureReason);
  }

  private saveSessionMetadata(
    record: ContentRecord,
    metadata: MediaSessionMetadata,
  ): Promise<ContentRecord> {
    const { width, height } = metadata.viewport;
    record.browserVersion = metadata.browserVersion;
    record.userAgent = metadata.userAgent;
    record.viewport = `${width}x${height}`;
    return this.repository.update(record);
  }
}
