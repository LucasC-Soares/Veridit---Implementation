import { Injectable } from '@nestjs/common';
import { ApiResponse } from '../../../../shared/types';
import { CapturedScreenshot } from '../../domain/media-sessions.port';
import { CaptureService } from '../capture.service';

@Injectable()
export class CaptureScreenshotUseCase {
  constructor(private readonly service: CaptureService) {}

  async execute(
    userId: number,
    recordId: number,
  ): Promise<ApiResponse<CapturedScreenshot>> {
    return {
      success: true,
      data: await this.service.captureScreenshot(userId, recordId),
      message: 'Tela capturada.',
    };
  }
}
