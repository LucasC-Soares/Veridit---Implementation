import { Module } from '@nestjs/common';
import { AccessTokenGuard } from '../access/infrastructure/guards/access-token.guard';
import { CaptureService } from './application/capture.service';
import { CAPTURE_REPOSITORY } from './domain/repositories/capture.repository';
import { CaptureController } from './infrastructure/controllers/capture.controller';
import { CaptureRepositoryImpl } from './infrastructure/repositories/capture.repository.impl';

@Module({
  controllers: [CaptureController],
  providers: [
    AccessTokenGuard,
    CaptureService,
    { provide: CAPTURE_REPOSITORY, useClass: CaptureRepositoryImpl },
  ],
})
export class CaptureModule {}
