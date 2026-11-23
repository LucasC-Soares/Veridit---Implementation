import { Injectable } from '@nestjs/common';
import { desc, sql } from 'drizzle-orm';
import { createHash } from 'node:crypto';
import { Transaction } from '../../../../database/database.types';
import { auditEvents } from '../../../../database/schema';
import { AuditEvent, AuditTrail } from '../../domain/audit-trail.port';

const AUDIT_TRAIL_LOCK_KEY = 2002;

type ChainedAuditEvent = AuditEvent & {
  previousHash: string | null;
  createdAt: Date;
};

@Injectable()
export class AuditTrailRepositoryImpl implements AuditTrail<Transaction> {
  async record(tx: Transaction, event: AuditEvent): Promise<void> {
    await this.lockTrailUntilCommit(tx);
    const chainedEvent: ChainedAuditEvent = {
      ...event,
      previousHash: await this.findLastRowHash(tx),
      createdAt: new Date(),
    };
    await tx.insert(auditEvents).values({
      ...chainedEvent,
      rowHash: this.hashRow(chainedEvent),
    });
  }

  private async lockTrailUntilCommit(tx: Transaction): Promise<void> {
    await tx.execute(
      sql`select pg_advisory_xact_lock(${AUDIT_TRAIL_LOCK_KEY})`,
    );
  }

  private async findLastRowHash(tx: Transaction): Promise<string | null> {
    const [lastEvent] = await tx
      .select({ rowHash: auditEvents.rowHash })
      .from(auditEvents)
      .orderBy(desc(auditEvents.id))
      .limit(1);
    return lastEvent?.rowHash ?? null;
  }

  private hashRow(event: ChainedAuditEvent): string {
    const hashedFields = JSON.stringify([
      event.previousHash,
      event.userId,
      event.action,
      event.entityType,
      event.entityId,
      event.correlationId,
      event.createdAt.toISOString(),
    ]);
    return createHash('sha256').update(hashedFields).digest('hex');
  }
}
