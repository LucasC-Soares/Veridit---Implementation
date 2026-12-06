import { Inject, Injectable } from '@nestjs/common';
import { asc, eq, isNull, sql } from 'drizzle-orm';
import { DATABASE } from '../../../database/database.module';
import type { Database, Transaction } from '../../../database/database.types';
import { outboxMessages } from '../../../database/schema';
import {
  OutboxMessagePublisher,
  OutboxRepository,
  PendingOutboxMessage,
} from '../domain/outbox.repository';

@Injectable()
export class OutboxRepositoryImpl implements OutboxRepository {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  async relayPendingMessages(
    batchSize: number,
    publishMessage: OutboxMessagePublisher,
  ): Promise<void> {
    await this.db.transaction(async (tx) => {
      const pendingMessages = await this.lockPendingMessages(tx, batchSize);
      for (const message of pendingMessages) {
        const isPublished = await publishMessage(message);
        if (isPublished) {
          await this.markAsPublished(tx, message.id);
        } else {
          await this.countFailedAttempt(tx, message.id);
        }
      }
    });
  }

  private lockPendingMessages(
    tx: Transaction,
    batchSize: number,
  ): Promise<PendingOutboxMessage[]> {
    return tx
      .select({
        id: outboxMessages.id,
        topic: outboxMessages.topic,
        payload: outboxMessages.payload,
        correlationId: outboxMessages.correlationId,
      })
      .from(outboxMessages)
      .where(isNull(outboxMessages.publishedAt))
      .orderBy(asc(outboxMessages.id))
      .limit(batchSize)
      .for('update', { skipLocked: true });
  }

  private async markAsPublished(tx: Transaction, id: number): Promise<void> {
    await tx
      .update(outboxMessages)
      .set({ publishedAt: new Date() })
      .where(eq(outboxMessages.id, id));
  }

  private async countFailedAttempt(tx: Transaction, id: number): Promise<void> {
    await tx
      .update(outboxMessages)
      .set({ attempts: sql`${outboxMessages.attempts} + 1` })
      .where(eq(outboxMessages.id, id));
  }
}
