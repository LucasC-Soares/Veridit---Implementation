import { Inject, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import {
  OBJECT_STORAGE,
  ObjectStorage,
} from '../../../shared/infrastructure/storage/object-storage.port';
import { ApiResponse } from '../../../shared/types';
import {
  EVIDENCE_ARTIFACTS_REPOSITORY,
  EvidenceArtifactsRepository,
} from '../domain/evidence-artifacts.repository';
import {
  CaptureInput,
  CaptureSessionManager,
  CaptureSessionMetadata,
} from './capture-session.manager';

const SCREENSHOT_ARTIFACT_TYPE = 'SCREENSHOT';
const SCREENSHOT_CONTENT_TYPE = 'image/png';

export interface CapturedScreenshot {
  id: number;
  fileName: string;
  sizeBytes: number;
  sha256: string;
  sourceUrl: string;
}

@Injectable()
export class MediaService {
  constructor(
    private readonly sessions: CaptureSessionManager,
    @Inject(OBJECT_STORAGE) private readonly storage: ObjectStorage,
    @Inject(EVIDENCE_ARTIFACTS_REPOSITORY)
    private readonly artifacts: EvidenceArtifactsRepository,
  ) {}

  async openSession(
    recordId: number,
    siteUrl: string,
  ): Promise<ApiResponse<CaptureSessionMetadata>> {
    const metadata = await this.sessions.open(recordId, siteUrl);
    return {
      success: true,
      data: metadata,
      message: 'Sessão de captura aberta.',
    };
  }

  getPreview(recordId: number): Promise<Buffer> {
    return this.sessions.preview(recordId);
  }

  applyInput(recordId: number, input: CaptureInput): Promise<void> {
    return this.sessions.applyInput(recordId, input);
  }

  async captureScreenshot(
    recordId: number,
  ): Promise<ApiResponse<CapturedScreenshot>> {
    const capturedAt = new Date();
    const screenshot = await this.sessions.screenshot(recordId);
    const objectKey = `records/${recordId}/screenshots/${randomUUID()}.png`;
    const storedObject = await this.storage.put(objectKey, screenshot.png);
    const artifact = await this.artifacts.register({
      recordId,
      objectKey,
      artifactType: SCREENSHOT_ARTIFACT_TYPE,
      sha256: storedObject.sha256,
      sizeBytes: storedObject.sizeBytes,
      sourceUrl: screenshot.pageUrl,
      contentType: SCREENSHOT_CONTENT_TYPE,
      fileName: this.screenshotFileName(capturedAt),
    });
    await this.storage.applyRetention(objectKey);
    return {
      success: true,
      data: {
        id: artifact.id,
        fileName: artifact.fileName,
        sizeBytes: artifact.sizeBytes,
        sha256: artifact.sha256,
        sourceUrl: screenshot.pageUrl,
      },
      message: 'Tela capturada.',
    };
  }

  async closeSession(recordId: number): Promise<ApiResponse<null>> {
    await this.sessions.close(recordId);
    return {
      success: true,
      data: null,
      message: 'Sessão de captura encerrada.',
    };
  }

  private screenshotFileName(capturedAt: Date): string {
    const timestamp = capturedAt.toISOString().replace(/[:.]/g, '-');
    return `tela-${timestamp}.png`;
  }
}
