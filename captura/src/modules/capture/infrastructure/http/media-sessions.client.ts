import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiResponse } from '../../../../shared/types';
import {
  MediaSessionMetadata,
  MediaSessionOpening,
  MediaSessions,
} from '../../domain/media-sessions.port';

const INTERNAL_TOKEN_HEADER = 'x-internal-token';
const MEDIA_UNAVAILABLE_STATUS: number = HttpStatus.SERVICE_UNAVAILABLE;
const MEDIA_UNAVAILABLE_MESSAGE = 'Serviço de mídia indisponível.';
const SESSION_NOT_OPENED_MESSAGE =
  'Não foi possível abrir a sessão de captura.';

interface MediaErrorBody {
  message?: unknown;
}

@Injectable()
export class MediaSessionsClient implements MediaSessions {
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
        failureReason: await this.readFailureReason(response),
        isMediaUnavailable: response.status === MEDIA_UNAVAILABLE_STATUS,
      };
    }
    const body = (await response.json()) as ApiResponse<MediaSessionMetadata>;
    return { isOpen: true, metadata: body.data };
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

  private async readFailureReason(response: Response): Promise<string> {
    try {
      const body = (await response.json()) as MediaErrorBody;
      if (typeof body.message === 'string') {
        return body.message;
      }
      return SESSION_NOT_OPENED_MESSAGE;
    } catch {
      return SESSION_NOT_OPENED_MESSAGE;
    }
  }
}
