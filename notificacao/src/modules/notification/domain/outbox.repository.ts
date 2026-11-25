export const OUTBOX_REPOSITORY = Symbol('OUTBOX_REPOSITORY');

export interface PendingOutboxMessage {
  id: number;
  topic: string;
  payload: unknown;
  correlationId: string;
}

export type OutboxMessagePublisher = (
  message: PendingOutboxMessage,
) => Promise<boolean>;

export interface OutboxRepository {
  relayPendingMessages(
    batchSize: number,
    publishMessage: OutboxMessagePublisher,
  ): Promise<void>;
}
