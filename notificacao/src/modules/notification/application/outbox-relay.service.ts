import {
  Inject,
  Injectable,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import {
  OUTBOX_REPOSITORY,
  OutboxRepository,
  PendingOutboxMessage,
} from '../domain/outbox.repository';
import {
  MESSAGE_BROKER,
  MessageBroker,
} from '../../../shared/infrastructure/messaging/message-broker.port';
import { ObservabilityService } from '../../../shared/infrastructure/observability/observability.service';

export const OUTBOX_RELAY_INTERVAL_MS = 1000;
export const OUTBOX_RELAY_BATCH_SIZE = 50;

@Injectable()
export class OutboxRelay implements OnApplicationBootstrap, OnModuleDestroy {
  private relayTimer?: NodeJS.Timeout;
  private isRelaying = false;

  constructor(
    @Inject(OUTBOX_REPOSITORY) private readonly repository: OutboxRepository,
    @Inject(MESSAGE_BROKER) private readonly broker: MessageBroker,
    private readonly observability: ObservabilityService,
  ) {}

  onApplicationBootstrap(): void {
    this.relayTimer = setInterval(
      () => void this.relayIfIdle(),
      OUTBOX_RELAY_INTERVAL_MS,
    );
  }

  onModuleDestroy(): void {
    clearInterval(this.relayTimer);
  }

  async relay(): Promise<void> {
    await this.repository.relayPendingMessages(
      OUTBOX_RELAY_BATCH_SIZE,
      (message) => this.publishSafely(message),
    );
  }

  private async relayIfIdle(): Promise<void> {
    if (this.isRelaying) return;
    this.isRelaying = true;
    try {
      await this.relay();
    } catch (error) {
      this.observability.error('notification.outbox.relay-failed', {
        reason: error instanceof Error ? error.message : String(error),
      });
    } finally {
      this.isRelaying = false;
    }
  }

  private async publishSafely(message: PendingOutboxMessage): Promise<boolean> {
    try {
      await this.broker.publish({
        id: String(message.id),
        topic: message.topic,
        correlationId: message.correlationId,
        payload: message.payload,
      });
      this.observability.log('notification.outbox.published', {
        outboxMessageId: message.id,
        topic: message.topic,
        correlationId: message.correlationId,
      });
      return true;
    } catch (error) {
      this.observability.error('notification.outbox.publish-failed', {
        outboxMessageId: message.id,
        topic: message.topic,
        correlationId: message.correlationId,
        reason: error instanceof Error ? error.message : String(error),
      });
      return false;
    }
  }
}
