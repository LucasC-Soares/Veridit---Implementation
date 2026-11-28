import { Injectable } from '@nestjs/common';
import { ApiResponse } from '../../../shared/types';
import {
  CaptureSessionManager,
  CaptureSessionMetadata,
} from './capture-session.manager';

@Injectable()
export class MediaService {
  constructor(private readonly sessions: CaptureSessionManager) {}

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

  async closeSession(recordId: number): Promise<ApiResponse<null>> {
    await this.sessions.close(recordId);
    return {
      success: true,
      data: null,
      message: 'Sessão de captura encerrada.',
    };
  }
}
