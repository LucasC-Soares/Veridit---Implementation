import { Injectable } from '@nestjs/common';
import { ApiResponse } from '../../../../shared/types';
import { ContentRecord } from '../../domain/entities/content-record.entity';
import { CaptureService } from '../capture.service';

@Injectable()
export class CompleteCaptureUseCase {
  constructor(private readonly service: CaptureService) {}

  async execute(
    userId: number,
    recordId: number,
  ): Promise<ApiResponse<ContentRecord>> {
    return {
      success: true,
      data: await this.service.complete(userId, recordId),
      message: 'Captura concluída. O registro está em processamento.',
    };
  }
}
