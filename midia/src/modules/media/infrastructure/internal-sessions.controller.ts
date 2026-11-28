import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Post,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import {
  IsIn,
  IsInt,
  IsNumber,
  IsString,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import {
  ALLOWED_INPUT_KEYS,
  CAPTURE_INPUT_KIND,
  CaptureInput,
} from '../application/capture-session.manager';
import { MediaService } from '../application/media.service';
import { InternalTokenGuard } from './internal-token.guard';

const MAX_SITE_URL_LENGTH = 2048;
const MAX_TYPED_TEXT_LENGTH = 500;

export class OpenCaptureSessionDto {
  @IsInt()
  @Min(1)
  recordId!: number;

  @IsString()
  @MaxLength(MAX_SITE_URL_LENGTH)
  siteUrl!: string;
}

export class CaptureInputDto {
  @IsIn(Object.values(CAPTURE_INPUT_KIND))
  kind!: CaptureInput['kind'];

  @ValidateIf(
    (input: CaptureInputDto) => input.kind === CAPTURE_INPUT_KIND.CLICK,
  )
  @IsNumber()
  @Min(0)
  x?: number;

  @ValidateIf(
    (input: CaptureInputDto) => input.kind === CAPTURE_INPUT_KIND.CLICK,
  )
  @IsNumber()
  @Min(0)
  y?: number;

  @ValidateIf(
    (input: CaptureInputDto) => input.kind === CAPTURE_INPUT_KIND.SCROLL,
  )
  @IsNumber()
  deltaX?: number;

  @ValidateIf(
    (input: CaptureInputDto) => input.kind === CAPTURE_INPUT_KIND.SCROLL,
  )
  @IsNumber()
  deltaY?: number;

  @ValidateIf(
    (input: CaptureInputDto) => input.kind === CAPTURE_INPUT_KIND.TYPE,
  )
  @IsString()
  @MaxLength(MAX_TYPED_TEXT_LENGTH)
  text?: string;

  @ValidateIf((input: CaptureInputDto) => input.kind === CAPTURE_INPUT_KIND.KEY)
  @IsIn(ALLOWED_INPUT_KEYS)
  key?: string;
}

@ApiExcludeController()
@Controller('internal/sessions')
@UseGuards(InternalTokenGuard)
export class InternalSessionsController {
  constructor(private readonly media: MediaService) {}

  @Post()
  open(@Body() dto: OpenCaptureSessionDto) {
    return this.media.openSession(dto.recordId, dto.siteUrl);
  }

  @Get(':recordId/preview')
  async preview(
    @Param('recordId', ParseIntPipe) recordId: number,
  ): Promise<StreamableFile> {
    const jpeg = await this.media.getPreview(recordId);
    return new StreamableFile(jpeg, { type: 'image/jpeg' });
  }

  @Post(':recordId/input')
  @HttpCode(HttpStatus.NO_CONTENT)
  applyInput(
    @Param('recordId', ParseIntPipe) recordId: number,
    @Body() dto: CaptureInputDto,
  ) {
    return this.media.applyInput(recordId, dto as CaptureInput);
  }

  @Post(':recordId/screenshots')
  captureScreenshot(@Param('recordId', ParseIntPipe) recordId: number) {
    return this.media.captureScreenshot(recordId);
  }

  @Delete(':recordId')
  close(@Param('recordId', ParseIntPipe) recordId: number) {
    return this.media.closeSession(recordId);
  }
}
