import { Inject, Injectable, OnApplicationBootstrap } from '@nestjs/common';
import {
  MESSAGE_BROKER,
  MessageBroker,
  MessageEnvelope,
} from '../../../shared/infrastructure/messaging/message-broker.port';
import { ObservabilityService } from '../../../shared/infrastructure/observability/observability.service';
import { RECORD_STATUS } from '../domain/entities/content-record.entity';
import {
  CAPTURE_REPOSITORY,
  CaptureRepository,
} from '../domain/repositories/capture.repository';

export const RECORD_PROCESSED_TOPIC = 'media.record-processed';

interface RecordProcessedPayload {
  recordId: number;
}

@Injectable()
export class RecordProcessedConsumer implements OnApplicationBootstrap {
  constructor(
    @Inject(MESSAGE_BROKER) private readonly broker: MessageBroker,
    @Inject(CAPTURE_REPOSITORY) private readonly repository: CaptureRepository,
    private readonly observability: ObservabilityService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.broker.subscribe<RecordProcessedPayload>(
      RECORD_PROCESSED_TOPIC,
      (message) => this.complete(message),
    );
  }

  async complete(
    message: MessageEnvelope<RecordProcessedPayload>,
  ): Promise<void> {
    const { recordId } = message.payload;
    const record = await this.repository.findById(recordId);
    if (record?.status !== RECORD_STATUS.PROCESSING) {
      this.observability.log(
        'Registro sem pós-processamento pendente; mensagem ignorada.',
        { recordId, correlationId: message.correlationId },
      );
      return;
    }

    record.status = RECORD_STATUS.COMPLETED;
    await this.repository.update(record);
    this.observability.log('Registro concluído após o pós-processamento.', {
      recordId,
      correlationId: message.correlationId,
    });
  }
}
