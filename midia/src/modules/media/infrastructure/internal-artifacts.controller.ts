import {
  Controller,
  Get,
  Inject,
  Param,
  ParseIntPipe,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { ApiResponse } from '../../../shared/types';
import { MediaService } from '../application/media.service';
import {
  EVIDENCE_ARTIFACTS_REPOSITORY,
  EvidenceArtifactsRepository,
  ListedEvidenceArtifact,
} from '../domain/evidence-artifacts.repository';
import { InternalTokenGuard } from './internal-token.guard';

@ApiExcludeController()
@Controller('internal')
@UseGuards(InternalTokenGuard)
export class InternalArtifactsController {
  constructor(
    @Inject(EVIDENCE_ARTIFACTS_REPOSITORY)
    private readonly artifacts: EvidenceArtifactsRepository,
    private readonly mediaService: MediaService,
  ) {}

  @Get('records/:recordId/artifacts')
  async listByRecord(
    @Param('recordId', ParseIntPipe) recordId: number,
  ): Promise<ApiResponse<ListedEvidenceArtifact[]>> {
    return {
      success: true,
      data: await this.artifacts.listByRecord(recordId),
      message: 'Artefatos do registro retornados.',
    };
  }

  @Get('artifacts/:id/content')
  async content(
    @Param('id', ParseIntPipe) id: number,
  ): Promise<StreamableFile> {
    const verifiedArtifact = await this.mediaService.readVerifiedArtifact(id);
    return new StreamableFile(verifiedArtifact.content, {
      type: verifiedArtifact.contentType,
      length: verifiedArtifact.content.byteLength,
    });
  }
}
