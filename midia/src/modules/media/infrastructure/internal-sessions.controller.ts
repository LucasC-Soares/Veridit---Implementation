import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { IsInt, IsString, MaxLength, Min } from 'class-validator';
import { MediaService } from '../application/media.service';
import { InternalTokenGuard } from './internal-token.guard';

const MAX_SITE_URL_LENGTH = 2048;

export class OpenCaptureSessionDto {
  @IsInt()
  @Min(1)
  recordId!: number;

  @IsString()
  @MaxLength(MAX_SITE_URL_LENGTH)
  siteUrl!: string;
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

  @Delete(':recordId')
  close(@Param('recordId', ParseIntPipe) recordId: number) {
    return this.media.closeSession(recordId);
  }
}
