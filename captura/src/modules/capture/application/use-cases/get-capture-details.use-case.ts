import { Injectable } from '@nestjs/common';
import { CaptureStatus } from '../../domain/entities/content-record.entity';
import { RecordArtifact } from '../../domain/media-sessions.port';
import { CaptureService } from '../capture.service';

const RECORDED_DATA_TYPE = {
  SCREENSHOT: 'SCREENSHOT',
  VIDEO: 'VIDEO',
} as const;

type RecordedDataType =
  (typeof RECORDED_DATA_TYPE)[keyof typeof RECORDED_DATA_TYPE];

export interface CaptureSessionDetails {
  browserVersion: string | null;
  userAgent: string | null;
  viewport: string | null;
}

export interface CaptureDetails {
  id: number;
  title: string;
  siteUrl: string;
  status: CaptureStatus;
  failureReason: string | null;
  startedAt: Date | null;
  finishedAt: Date | null;
  responsibleName: string | null;
  recordedDataTypes: RecordedDataType[];
  screenshotCount: number;
  videoCount: number;
  session: CaptureSessionDetails;
  artifacts: RecordArtifact[];
}

@Injectable()
export class GetCaptureDetailsUseCase {
  constructor(private readonly service: CaptureService) {}

  async execute(userId: number, recordId: number): Promise<CaptureDetails> {
    const { record, artifacts } = await this.service.getWithArtifacts(
      userId,
      recordId,
    );
    const screenshotCount = this.countOfType(
      artifacts,
      RECORDED_DATA_TYPE.SCREENSHOT,
    );
    const videoCount = this.countOfType(artifacts, RECORDED_DATA_TYPE.VIDEO);
    return {
      id: record.id,
      title: record.title,
      siteUrl: record.siteUrl,
      status: record.status,
      failureReason: record.failureReason,
      startedAt: record.startedAt,
      finishedAt: record.finishedAt,
      responsibleName: record.responsibleName,
      recordedDataTypes: this.recordedDataTypes(screenshotCount, videoCount),
      screenshotCount,
      videoCount,
      session: {
        browserVersion: record.browserVersion,
        userAgent: record.userAgent,
        viewport: record.viewport,
      },
      artifacts,
    };
  }

  private countOfType(
    artifacts: RecordArtifact[],
    dataType: RecordedDataType,
  ): number {
    return artifacts.filter((artifact) => artifact.artifactType === dataType)
      .length;
  }

  private recordedDataTypes(
    screenshotCount: number,
    videoCount: number,
  ): RecordedDataType[] {
    const recordedDataTypes: RecordedDataType[] = [];
    if (screenshotCount > 0) {
      recordedDataTypes.push(RECORDED_DATA_TYPE.SCREENSHOT);
    }
    if (videoCount > 0) {
      recordedDataTypes.push(RECORDED_DATA_TYPE.VIDEO);
    }
    return recordedDataTypes;
  }
}
