import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Readable } from 'node:stream';
import { ReadableStream as NodeReadableStream } from 'node:stream/web';
import { ApiResponse } from '../../../../shared/types';
import {
  MediaArtifactContent,
  MediaArtifactContents,
} from '../../application/use-cases/download-capture-artifact.use-case';
import {
  CaptureInput,
  CapturedScreenshot,
  MediaRecordArtifacts,
  MediaRequestFailure,
  MediaScreenshotCapture,
  MediaSessionClosing,
  MediaSessionInput,
  MediaSessionMetadata,
  MediaSessionOpening,
  MediaSessionPreview,
  MediaSessions,
  RecordArtifact,
} from '../../domain/media-sessions.port';

const INTERNAL_TOKEN_HEADER = 'x-internal-token';
const MEDIA_UNAVAILABLE_STATUS: number = HttpStatus.SERVICE_UNAVAILABLE;
const SESSION_ALREADY_CLOSED_STATUS: number = HttpStatus.NOT_FOUND;
const COMPROMISED_ARTIFACT_STATUS: number = HttpStatus.CONFLICT;
const MEDIA_UNAVAILABLE_MESSAGE = 'Serviço de mídia indisponível.';
const SESSION_NOT_OPENED_MESSAGE =
  'Não foi possível abrir a sessão de captura.';
const SCREENSHOT_NOT_CAPTURED_MESSAGE = 'Não foi possível capturar a tela.';
const PREVIEW_UNAVAILABLE_MESSAGE = 'Não foi possível obter a prévia.';
const INPUT_NOT_APPLIED_MESSAGE =
  'Não foi possível aplicar a ação no navegador de captura.';
const SESSION_NOT_CLOSED_MESSAGE =
  'Não foi possível encerrar a sessão de captura.';
const ARTIFACTS_NOT_LISTED_MESSAGE =
  'Não foi possível consultar os artefatos do registro.';
const ARTIFACT_NOT_DELIVERED_MESSAGE =
  'Não foi possível obter o arquivo do registro.';

interface MediaErrorBody {
  message?: unknown;
}

@Injectable()
export class MediaSessionsClient
  implements MediaSessions, MediaArtifactContents
{
  private readonly mediaServiceUrl: string;
  private readonly internalToken: string;

  constructor(config: ConfigService) {
    this.mediaServiceUrl = config.getOrThrow<string>('MEDIA_SERVICE_URL');
    this.internalToken = config.getOrThrow<string>('INTERNAL_SERVICE_TOKEN');
  }

  async open(recordId: number, siteUrl: string): Promise<MediaSessionOpening> {
    const response = await this.requestSession(recordId, siteUrl);
    if (!response) {
      return {
        isOpen: false,
        failureReason: MEDIA_UNAVAILABLE_MESSAGE,
        isMediaUnavailable: true,
      };
    }
    if (!response.ok) {
      return {
        isOpen: false,
        failureReason: await this.readFailureReason(
          response,
          SESSION_NOT_OPENED_MESSAGE,
        ),
        isMediaUnavailable: response.status === MEDIA_UNAVAILABLE_STATUS,
      };
    }
    const body = (await response.json()) as ApiResponse<MediaSessionMetadata>;
    return { isOpen: true, metadata: body.data };
  }

  async captureScreenshot(recordId: number): Promise<MediaScreenshotCapture> {
    const response = await this.requestMedia(
      'POST',
      `/internal/sessions/${recordId}/screenshots`,
    );
    if (!response?.ok) {
      const failure = await this.describeFailure(
        response,
        SCREENSHOT_NOT_CAPTURED_MESSAGE,
      );
      return { isCaptured: false, ...failure };
    }
    const body = (await response.json()) as ApiResponse<CapturedScreenshot>;
    return { isCaptured: true, screenshot: body.data };
  }

  async preview(recordId: number): Promise<MediaSessionPreview> {
    const response = await this.requestMedia(
      'GET',
      `/internal/sessions/${recordId}/preview`,
    );
    if (!response?.ok) {
      const failure = await this.describeFailure(
        response,
        PREVIEW_UNAVAILABLE_MESSAGE,
      );
      return { isAvailable: false, ...failure };
    }
    const jpeg = Buffer.from(await response.arrayBuffer());
    return { isAvailable: true, jpeg };
  }

  async sendInput(
    recordId: number,
    input: CaptureInput,
  ): Promise<MediaSessionInput> {
    const response = await this.requestMedia(
      'POST',
      `/internal/sessions/${recordId}/input`,
      input,
    );
    if (!response?.ok) {
      const failure = await this.describeFailure(
        response,
        INPUT_NOT_APPLIED_MESSAGE,
      );
      return { isApplied: false, ...failure };
    }
    return { isApplied: true };
  }

  async close(recordId: number): Promise<MediaSessionClosing> {
    const response = await this.requestMedia(
      'DELETE',
      `/internal/sessions/${recordId}`,
    );
    const isSessionAlreadyClosed =
      response?.status === SESSION_ALREADY_CLOSED_STATUS;
    if (response?.ok || isSessionAlreadyClosed) {
      return { isClosed: true };
    }
    const failure = await this.describeFailure(
      response,
      SESSION_NOT_CLOSED_MESSAGE,
    );
    return { isClosed: false, ...failure };
  }

  async listArtifacts(recordId: number): Promise<MediaRecordArtifacts> {
    const response = await this.requestMedia(
      'GET',
      `/internal/records/${recordId}/artifacts`,
    );
    if (!response?.ok) {
      const failure = await this.describeFailure(
        response,
        ARTIFACTS_NOT_LISTED_MESSAGE,
      );
      return { isListed: false, ...failure };
    }
    const body = (await response.json()) as ApiResponse<RecordArtifact[]>;
    return { isListed: true, artifacts: body.data };
  }

  async fetchVerifiedContent(
    artifactId: number,
  ): Promise<MediaArtifactContent> {
    const response = await this.requestMedia(
      'GET',
      `/internal/artifacts/${artifactId}/content`,
    );
    if (!response?.ok || !response.body) {
      const failure = await this.describeFailure(
        response,
        ARTIFACT_NOT_DELIVERED_MESSAGE,
      );
      const isCompromised = response?.status === COMPROMISED_ARTIFACT_STATUS;
      return { isDelivered: false, isCompromised, ...failure };
    }
    const content = Readable.fromWeb(response.body as NodeReadableStream);
    return { isDelivered: true, content };
  }

  private async requestSession(
    recordId: number,
    siteUrl: string,
  ): Promise<Response | null> {
    try {
      return await fetch(`${this.mediaServiceUrl}/internal/sessions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          [INTERNAL_TOKEN_HEADER]: this.internalToken,
        },
        body: JSON.stringify({ recordId, siteUrl }),
      });
    } catch {
      return null;
    }
  }

  private async requestMedia(
    method: 'GET' | 'POST' | 'DELETE',
    path: string,
    jsonBody?: object,
  ): Promise<Response | null> {
    const headers: Record<string, string> = {
      [INTERNAL_TOKEN_HEADER]: this.internalToken,
    };
    if (jsonBody) {
      headers['Content-Type'] = 'application/json';
    }
    try {
      return await fetch(`${this.mediaServiceUrl}${path}`, {
        method,
        headers,
        body: jsonBody ? JSON.stringify(jsonBody) : undefined,
      });
    } catch {
      return null;
    }
  }

  private async describeFailure(
    response: Response | null,
    fallbackMessage: string,
  ): Promise<MediaRequestFailure> {
    if (!response) {
      return {
        failureReason: MEDIA_UNAVAILABLE_MESSAGE,
        isMediaUnavailable: true,
      };
    }
    return {
      failureReason: await this.readFailureReason(response, fallbackMessage),
      isMediaUnavailable: response.status === MEDIA_UNAVAILABLE_STATUS,
    };
  }

  private async readFailureReason(
    response: Response,
    fallbackMessage: string,
  ): Promise<string> {
    try {
      const body = (await response.json()) as MediaErrorBody;
      if (typeof body.message === 'string') {
        return body.message;
      }
      return fallbackMessage;
    } catch {
      return fallbackMessage;
    }
  }
}
