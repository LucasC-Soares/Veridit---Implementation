import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, sql } from 'drizzle-orm';
import { DATABASE } from '../../../../database/database.module';
import { Database, Transaction } from '../../../../database/database.types';
import { contentRecords, creditLedger } from '../../../../database/schema';
import { AUDIT_TRAIL, AuditTrail } from '../../domain/audit-trail.port';
import {
  CaptureStatus,
  ContentRecord,
  RECORD_STATUS,
} from '../../domain/entities/content-record.entity';
import { CaptureRepository } from '../../domain/repositories/capture.repository';

type ContentRecordRow = typeof contentRecords.$inferSelect;

const CREDIT_HOLDER_LOCK_NAMESPACE = 2002;

const CAPTURE_CREDIT_COST = 1;

const LEDGER_ENTRY_TYPE = {
  CAPTURE_DEBIT: 'CAPTURE_DEBIT',
  CAPTURE_REFUND: 'CAPTURE_REFUND',
} as const;

const RECORD_AUDIT = {
  ENTITY_TYPE: 'content_record',
  STARTED: 'capture.record.started',
  FAILED: 'capture.record.failed',
} as const;

@Injectable()
export class CaptureRepositoryImpl implements CaptureRepository {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    @Inject(AUDIT_TRAIL) private readonly auditTrail: AuditTrail<Transaction>,
  ) {}

  async startWithCreditDebit(
    record: ContentRecord,
    correlationId: string,
  ): Promise<ContentRecord | null> {
    return this.db.transaction(async (tx) => {
      await this.lockCreditHolderUntilCommit(tx, record.userId);
      const balance = await this.sumCreditBalance(tx, record.userId);
      const hasEnoughCredits = balance >= CAPTURE_CREDIT_COST;
      if (!hasEnoughCredits) {
        return null;
      }

      const [row] = await tx
        .insert(contentRecords)
        .values({
          userId: record.userId,
          title: record.title,
          siteUrl: record.siteUrl,
          status: record.status,
          details: record.details,
          responsibleName: record.responsibleName,
          browserVersion: record.browserVersion,
          userAgent: record.userAgent,
          viewport: record.viewport,
          failureReason: record.failureReason,
          startedAt: record.startedAt,
          finishedAt: record.finishedAt,
        })
        .returning();
      await tx.insert(creditLedger).values({
        userId: row.userId,
        recordId: row.id,
        amount: -CAPTURE_CREDIT_COST,
        entryType: LEDGER_ENTRY_TYPE.CAPTURE_DEBIT,
        idempotencyKey: `record:${row.id}:debit`,
      });
      await this.auditTrail.record(tx, {
        userId: row.userId,
        action: RECORD_AUDIT.STARTED,
        entityType: RECORD_AUDIT.ENTITY_TYPE,
        entityId: String(row.id),
        correlationId,
      });
      return this.toContentRecord(row);
    });
  }

  async failWithCreditRefund(
    recordId: number,
    failureReason: string,
    correlationId: string,
  ): Promise<boolean> {
    return this.db.transaction(async (tx) => {
      const [failedRecord] = await tx
        .update(contentRecords)
        .set({
          status: RECORD_STATUS.FAILED,
          failureReason,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(contentRecords.id, recordId),
            eq(contentRecords.status, RECORD_STATUS.IN_PROGRESS),
          ),
        )
        .returning({ id: contentRecords.id, userId: contentRecords.userId });
      if (!failedRecord) {
        return false;
      }

      await tx
        .insert(creditLedger)
        .values({
          userId: failedRecord.userId,
          recordId: failedRecord.id,
          amount: CAPTURE_CREDIT_COST,
          entryType: LEDGER_ENTRY_TYPE.CAPTURE_REFUND,
          idempotencyKey: `record:${failedRecord.id}:refund`,
        })
        .onConflictDoNothing({ target: creditLedger.idempotencyKey });
      await this.auditTrail.record(tx, {
        userId: failedRecord.userId,
        action: RECORD_AUDIT.FAILED,
        entityType: RECORD_AUDIT.ENTITY_TYPE,
        entityId: String(failedRecord.id),
        correlationId,
      });
      return true;
    });
  }

  async findById(id: number): Promise<ContentRecord | null> {
    const [row] = await this.db
      .select()
      .from(contentRecords)
      .where(eq(contentRecords.id, id))
      .limit(1);
    if (!row) {
      return null;
    }
    return this.toContentRecord(row);
  }

  async listByUser(userId: number): Promise<ContentRecord[]> {
    const rows = await this.db
      .select()
      .from(contentRecords)
      .where(eq(contentRecords.userId, userId))
      .orderBy(asc(contentRecords.createdAt));
    return rows.map((row) => this.toContentRecord(row));
  }

  async update(record: ContentRecord): Promise<ContentRecord> {
    const [row] = await this.db
      .update(contentRecords)
      .set({
        status: record.status,
        details: record.details,
        responsibleName: record.responsibleName,
        browserVersion: record.browserVersion,
        userAgent: record.userAgent,
        viewport: record.viewport,
        failureReason: record.failureReason,
        startedAt: record.startedAt,
        finishedAt: record.finishedAt,
        updatedAt: new Date(),
      })
      .where(eq(contentRecords.id, record.id))
      .returning();
    if (!row) {
      throw new Error(`Registro de conteúdo ${record.id} não encontrado.`);
    }
    return this.toContentRecord(row);
  }

  private async lockCreditHolderUntilCommit(
    tx: Transaction,
    userId: number,
  ): Promise<void> {
    await tx.execute(
      sql`select pg_advisory_xact_lock(${CREDIT_HOLDER_LOCK_NAMESPACE}, ${userId})`,
    );
  }

  private async sumCreditBalance(
    tx: Transaction,
    userId: number,
  ): Promise<number> {
    const [row] = await tx
      .select({
        balance: sql<string>`coalesce(sum(${creditLedger.amount}), 0)`,
      })
      .from(creditLedger)
      .where(eq(creditLedger.userId, userId));
    return Number(row?.balance ?? 0);
  }

  private toContentRecord(row: ContentRecordRow): ContentRecord {
    const record = new ContentRecord(
      row.id,
      row.userId,
      row.title,
      row.siteUrl,
      row.status as CaptureStatus,
      row.details as Record<string, unknown> | null,
      row.createdAt,
    );
    record.responsibleName = row.responsibleName;
    record.browserVersion = row.browserVersion;
    record.userAgent = row.userAgent;
    record.viewport = row.viewport;
    record.failureReason = row.failureReason;
    record.startedAt = row.startedAt;
    record.finishedAt = row.finishedAt;
    record.updatedAt = row.updatedAt;
    return record;
  }
}
