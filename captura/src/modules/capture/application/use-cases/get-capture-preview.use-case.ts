import { Injectable } from '@nestjs/common';
import { CaptureService } from '../capture.service';

@Injectable()
export class GetCapturePreviewUseCase {
  constructor(private readonly service: CaptureService) {}

  execute(userId: number, recordId: number): Promise<Buffer> {
    return this.service.preview(userId, recordId);
  }
}
