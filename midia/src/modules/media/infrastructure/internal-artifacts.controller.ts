import {
  Controller,
  Get,
  Inject,
  Param,
  ParseIntPipe,
  UseGuards,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { ApiResponse } from '../../../shared/types';
import {
  EVIDENCE_ARTIFACTS_REPOSITORY,
  EvidenceArtifactsRepository,
  ListedEvidenceArtifact,
} from '../domain/evidence-artifacts.repository';
import { InternalTokenGuard } from './internal-token.guard';

@ApiExcludeController()
@Controller('internal/records')
@UseGuards(InternalTokenGuard)
export class InternalArtifactsController {
  constructor(
    @Inject(EVIDENCE_ARTIFACTS_REPOSITORY)
    private readonly artifacts: EvidenceArtifactsRepository,
  ) {}

  @Get(':recordId/artifacts')
  async listByRecord(
    @Param('recordId', ParseIntPipe) recordId: number,
  ): Promise<ApiResponse<ListedEvidenceArtifact[]>> {
    return {
      success: true,
      data: await this.artifacts.listByRecord(recordId),
      message: 'Artefatos do registro retornados.',
    };
  }
}
