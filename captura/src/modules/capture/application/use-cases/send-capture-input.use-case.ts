import { Injectable } from '@nestjs/common';
import { ApiResponse } from '../../../../shared/types';
import { CaptureInput } from '../../domain/media-sessions.port';
import { CaptureService } from '../capture.service';

@Injectable()
export class SendCaptureInputUseCase {
  constructor(private readonly service: CaptureService) {}

  async execute(
    userId: number,
    recordId: number,
    input: CaptureInput,
  ): Promise<ApiResponse<null>> {
    await this.service.sendInput(userId, recordId, input);
    return {
      success: true,
      data: null,
      message: 'Ação aplicada no navegador de captura.',
    };
  }
}
