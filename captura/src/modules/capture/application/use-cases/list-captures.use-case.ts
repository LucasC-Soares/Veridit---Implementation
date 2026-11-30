import { Injectable } from '@nestjs/common';
import { PaginatedResponse } from '../../../../shared/types';
import { ListedCaptureRecord } from '../../domain/repositories/capture.repository';
import { CaptureService } from '../capture.service';
import { ListCapturesQueryDto } from '../dtos/capture.dto';

@Injectable()
export class ListCapturesUseCase {
  constructor(private readonly service: CaptureService) {}

  async execute(
    userId: number,
    query: ListCapturesQueryDto,
  ): Promise<PaginatedResponse<ListedCaptureRecord>> {
    const { page, limit } = query;
    const { records, total } = await this.service.list(userId, page, limit);
    return {
      success: true,
      data: records,
      message: 'Registros retornados com sucesso.',
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }
}
