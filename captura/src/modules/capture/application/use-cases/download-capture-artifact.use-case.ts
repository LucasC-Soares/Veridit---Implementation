import {
  BadGatewayException,
  ConflictException,
  HttpException,
  Inject,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Readable } from 'node:stream';
import { RECORD_STATUS } from '../../domain/entities/content-record.entity';
import { MediaRequestFailure } from '../../domain/media-sessions.port';
import { CaptureService } from '../capture.service';

export const MEDIA_ARTIFACT_CONTENTS = Symbol('MEDIA_ARTIFACT_CONTENTS');
export const ARTIFACT_DOWNLOAD_AUDIT = Symbol('ARTIFACT_DOWNLOAD_AUDIT');

export type MediaArtifactContent =
  | { isDelivered: true; content: Readable }
  | ({ isDelivered: false; isCompromised: boolean } & MediaRequestFailure);

export interface MediaArtifactContents {
  fetchVerifiedContent(artifactId: number): Promise<MediaArtifactContent>;
}

export interface ArtifactDownload {
  userId: number;
  artifactId: number;
}

export interface ArtifactDownloadAudit {
  recordArtifactDownload(download: ArtifactDownload): Promise<void>;
}

export const DOWNLOADABLE_ARTIFACT = {
  REPORT: 'REPORT',
  ZIP: 'ZIP',
} as const;

export type DownloadableArtifactType =
  (typeof DOWNLOADABLE_ARTIFACT)[keyof typeof DOWNLOADABLE_ARTIFACT];

export interface CaptureArtifactDownload {
  content: Readable;
  fileName: string;
  contentType: string;
  sizeBytes: number;
}

const DOWNLOAD_CONTENT_TYPE: Record<DownloadableArtifactType, string> = {
  REPORT: 'application/pdf',
  ZIP: 'application/zip',
};

const ARTIFACT_NOT_READY_MESSAGE =
  'O relatório e o ZIP ficam disponíveis quando o processamento do registro terminar.';

@Injectable()
export class DownloadCaptureArtifactUseCase {
  constructor(
    private readonly service: CaptureService,
    @Inject(MEDIA_ARTIFACT_CONTENTS)
    private readonly artifactContents: MediaArtifactContents,
    @Inject(ARTIFACT_DOWNLOAD_AUDIT)
    private readonly downloadAudit: ArtifactDownloadAudit,
  ) {}

  async execute(
    userId: number,
    recordId: number,
    artifactType: DownloadableArtifactType,
  ): Promise<CaptureArtifactDownload> {
    const { record, artifacts } = await this.service.getWithArtifacts(
      userId,
      recordId,
    );
    const artifact = artifacts.find(
      (recordArtifact) => recordArtifact.artifactType === artifactType,
    );
    const isProcessingFinished = record.status === RECORD_STATUS.COMPLETED;
    if (!isProcessingFinished || !artifact) {
      throw new ConflictException(ARTIFACT_NOT_READY_MESSAGE);
    }

    const delivery = await this.artifactContents.fetchVerifiedContent(
      artifact.id,
    );
    if (!delivery.isDelivered) {
      throw this.deliveryFailureError(delivery);
    }

    await this.downloadAudit.recordArtifactDownload({
      userId,
      artifactId: artifact.id,
    });
    return {
      content: delivery.content,
      fileName: this.downloadFileName(record.id, artifactType),
      contentType: DOWNLOAD_CONTENT_TYPE[artifactType],
      sizeBytes: artifact.sizeBytes,
    };
  }

  private downloadFileName(
    recordId: number,
    artifactType: DownloadableArtifactType,
  ): string {
    if (artifactType === DOWNLOADABLE_ARTIFACT.REPORT) {
      return `veridit-registro-${recordId}-relatorio.pdf`;
    }
    return `veridit-registro-${recordId}.zip`;
  }

  private deliveryFailureError(
    failure: { isCompromised: boolean } & MediaRequestFailure,
  ): HttpException {
    if (failure.isCompromised) {
      return new ConflictException(failure.failureReason);
    }
    if (failure.isMediaUnavailable) {
      return new ServiceUnavailableException(failure.failureReason);
    }
    return new BadGatewayException(failure.failureReason);
  }
}
