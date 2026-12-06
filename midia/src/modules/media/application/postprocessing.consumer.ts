import { Inject, Injectable, OnApplicationBootstrap } from '@nestjs/common';
import {
  MESSAGE_BROKER,
  MessageBroker,
  MessageEnvelope,
} from '../../../shared/infrastructure/messaging/message-broker.port';
import { ObservabilityService } from '../../../shared/infrastructure/observability/observability.service';
import { RecordArchiveService } from './record-archive.service';
import { CompletedRecord, RecordReportService } from './record-report.service';

export const CAPTURE_COMPLETED_TOPIC = 'capture.completed';

interface CaptureCompletedPayload {
  recordId: number;
  userId: number;
  title: string;
  siteUrl: string;
  startedAt: string | null;
  finishedAt: string;
}

@Injectable()
export class PostprocessingConsumer implements OnApplicationBootstrap {
  constructor(
    @Inject(MESSAGE_BROKER) private readonly broker: MessageBroker,
    private readonly reports: RecordReportService,
    private readonly archives: RecordArchiveService,
    private readonly observability: ObservabilityService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.broker.subscribe<CaptureCompletedPayload>(
      CAPTURE_COMPLETED_TOPIC,
      (message) => this.process(message),
    );
  }

  async process(
    message: MessageEnvelope<CaptureCompletedPayload>,
  ): Promise<void> {
    const completedCapture = message.payload;
    const completedRecord: CompletedRecord = {
      recordId: completedCapture.recordId,
      userId: completedCapture.userId,
      title: completedCapture.title,
      siteUrl: completedCapture.siteUrl,
      startedAt: this.parseOptionalDate(completedCapture.startedAt),
      finishedAt: new Date(completedCapture.finishedAt),
    };
    try {
      await this.reports.generate(completedRecord, message.correlationId);
      await this.archives.generate(completedRecord, message.correlationId);
    } catch (error) {
      this.observability.error('Falha no pós-processamento do registro.', {
        recordId: completedCapture.recordId,
        correlationId: message.correlationId,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  private parseOptionalDate(isoDate: string | null): Date | null {
    if (!isoDate) {
      return null;
    }
    return new Date(isoDate);
  }
}
