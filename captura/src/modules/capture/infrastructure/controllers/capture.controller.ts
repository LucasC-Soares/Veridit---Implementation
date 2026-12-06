import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Post,
  Query,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { AccessTokenGuard } from '../../../access/infrastructure/guards/access-token.guard';
import {
  AuthenticatedUser,
  CurrentUser,
} from '../../../access/infrastructure/decorators/current-user.decorator';
import {
  CaptureInputDto,
  CreateCaptureDto,
  ListCapturesQueryDto,
} from '../../application/dtos/capture.dto';
import { CaptureScreenshotUseCase } from '../../application/use-cases/capture-screenshot.use-case';
import { CompleteCaptureUseCase } from '../../application/use-cases/complete-capture.use-case';
import {
  CaptureArtifactDownload,
  DOWNLOADABLE_ARTIFACT,
  DownloadCaptureArtifactUseCase,
} from '../../application/use-cases/download-capture-artifact.use-case';
import { GetCaptureDetailsUseCase } from '../../application/use-cases/get-capture-details.use-case';
import { GetCapturePreviewUseCase } from '../../application/use-cases/get-capture-preview.use-case';
import { ListCapturesUseCase } from '../../application/use-cases/list-captures.use-case';
import { SendCaptureInputUseCase } from '../../application/use-cases/send-capture-input.use-case';
import { StartCaptureUseCase } from '../../application/use-cases/start-capture.use-case';
import { CaptureInput } from '../../domain/media-sessions.port';

@ApiTags('Captura')
@Controller('captures')
@UseGuards(AccessTokenGuard)
export class CaptureController {
  constructor(
    private readonly startCaptureUseCase: StartCaptureUseCase,
    private readonly listCapturesUseCase: ListCapturesUseCase,
    private readonly captureScreenshotUseCase: CaptureScreenshotUseCase,
    private readonly getCapturePreviewUseCase: GetCapturePreviewUseCase,
    private readonly sendCaptureInputUseCase: SendCaptureInputUseCase,
    private readonly completeCaptureUseCase: CompleteCaptureUseCase,
    private readonly getCaptureDetailsUseCase: GetCaptureDetailsUseCase,
    private readonly downloadCaptureArtifactUseCase: DownloadCaptureArtifactUseCase,
  ) {}

  @Post()
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateCaptureDto,
  ) {
    return this.startCaptureUseCase.execute(user.id, dto);
  }

  @Get()
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListCapturesQueryDto,
  ) {
    return this.listCapturesUseCase.execute(user.id, query);
  }

  @Get(':id')
  get(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.getCaptureDetailsUseCase.execute(user.id, id);
  }

  @Post(':id/screenshots')
  captureScreenshot(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.captureScreenshotUseCase.execute(user.id, id);
  }

  @Get(':id/preview')
  async preview(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseIntPipe) id: number,
  ): Promise<StreamableFile> {
    const jpeg = await this.getCapturePreviewUseCase.execute(user.id, id);
    return new StreamableFile(jpeg, { type: 'image/jpeg' });
  }

  @Post(':id/input')
  @HttpCode(HttpStatus.OK)
  sendInput(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CaptureInputDto,
  ) {
    return this.sendCaptureInputUseCase.execute(
      user.id,
      id,
      dto as CaptureInput,
    );
  }

  @Post(':id/complete')
  @HttpCode(HttpStatus.OK)
  complete(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.completeCaptureUseCase.execute(user.id, id);
  }

  @Get(':id/report')
  async downloadReport(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseIntPipe) id: number,
  ): Promise<StreamableFile> {
    const report = await this.downloadCaptureArtifactUseCase.execute(
      user.id,
      id,
      DOWNLOADABLE_ARTIFACT.REPORT,
    );
    return this.asAttachment(report);
  }

  @Get(':id/zip')
  async downloadZip(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseIntPipe) id: number,
  ): Promise<StreamableFile> {
    const archive = await this.downloadCaptureArtifactUseCase.execute(
      user.id,
      id,
      DOWNLOADABLE_ARTIFACT.ZIP,
    );
    return this.asAttachment(archive);
  }

  private asAttachment(download: CaptureArtifactDownload): StreamableFile {
    return new StreamableFile(download.content, {
      type: download.contentType,
      disposition: `attachment; filename="${download.fileName}"`,
      length: download.sizeBytes,
    });
  }
}
