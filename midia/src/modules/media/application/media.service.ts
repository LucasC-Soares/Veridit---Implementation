import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import { ObservabilityService } from '../../../shared/infrastructure/observability/observability.service';
import {
  OBJECT_STORAGE,
  ObjectStorage,
} from '../../../shared/infrastructure/storage/object-storage.port';
import { ApiResponse } from '../../../shared/types';
import {
  DownloadableEvidenceArtifact,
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
const ARTIFACT_NOT_FOUND_MESSAGE = 'Artefato não encontrado.';
const COMPROMISED_ARTIFACT_MESSAGE =
  'O arquivo não confere com o hash SHA-256 registrado e não será entregue.';

export interface VerifiedArtifactContent {
  content: Buffer;
  contentType: string;
}

interface ReadObject {
  content: Buffer;
  sha256: string;
}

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
    private readonly observability: ObservabilityService,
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

  async readVerifiedArtifact(
    artifactId: number,
  ): Promise<VerifiedArtifactContent> {
    const artifact = await this.artifacts.findDownloadableById(artifactId);
    if (!artifact) {
      throw new NotFoundException(ARTIFACT_NOT_FOUND_MESSAGE);
    }
    const storedObject = await this.readWithSha256(artifact.objectKey);
    if (storedObject.sha256 !== artifact.sha256) {
      this.reportCompromisedArtifact(artifact, storedObject.sha256);
      throw new ConflictException(COMPROMISED_ARTIFACT_MESSAGE);
    }
    return {
      content: storedObject.content,
      contentType: artifact.contentType,
    };
  }

  private async readWithSha256(objectKey: string): Promise<ReadObject> {
    const objectStream: Readable = await this.storage.get(objectKey);
    const hash = createHash('sha256');
    const chunks: Buffer[] = [];
    for await (const chunk of objectStream as AsyncIterable<Buffer>) {
      hash.update(chunk);
      chunks.push(chunk);
    }
    return { content: Buffer.concat(chunks), sha256: hash.digest('hex') };
  }

  private reportCompromisedArtifact(
    artifact: DownloadableEvidenceArtifact,
    storedObjectSha256: string,
  ): void {
    this.observability.error('Artefato comprometido: hash divergente.', {
      artifactId: artifact.id,
      recordId: artifact.recordId,
      objectKey: artifact.objectKey,
      registeredSha256: artifact.sha256,
      storedObjectSha256,
    });
  }

  private screenshotFileName(capturedAt: Date): string {
    const timestamp = capturedAt.toISOString().replace(/[:.]/g, '-');
    return `tela-${timestamp}.png`;
  }
}
