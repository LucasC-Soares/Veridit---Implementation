import { Injectable } from '@nestjs/common';
import { ApiResponse } from '../../../../shared/types';
import { ContentRecord } from '../../domain/entities/content-record.entity';
import { CaptureService } from '../capture.service';
import { CreateCaptureDto } from '../dtos/capture.dto';

@Injectable()
export class StartCaptureUseCase {
  constructor(private readonly service: CaptureService) {}

  async execute(
    userId: number,
    input: CreateCaptureDto,
  ): Promise<ApiResponse<ContentRecord>> {
    return {
      success: true,
      data: await this.service.start(userId, input.title, input.siteUrl),
      message: 'Registro iniciado e sessão de captura aberta.',
    };
  }
}
