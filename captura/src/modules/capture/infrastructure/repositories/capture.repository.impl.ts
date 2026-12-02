import { Inject, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, sql } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { DATABASE } from '../../../../database/database.module';
import { Database, Transaction } from '../../../../database/database.types';
import {
  contentRecords,
  creditLedger,
  evidenceArtifacts,
  outboxMessages,
} from '../../../../database/schema';
import {
  ArtifactDownload,
  ArtifactDownloadAudit,
} from '../../application/use-cases/download-capture-artifact.use-case';
import { AUDIT_TRAIL, AuditTrail } from '../../domain/audit-trail.port';
import {
  CaptureStatus,
  ContentRecord,
  RECORD_STATUS,
} from '../../domain/entities/content-record.entity';
import {
  CaptureCompletion,
  CaptureListPage,
  CaptureRepository,
  ListedCaptureRecords,
  NotifiedCaptureFailure,
} from '../../domain/repositories/capture.repository';

type ContentRecordRow = typeof contentRecords.$inferSelect;

const SCREENSHOT_ARTIFACT_TYPE = 'SCREENSHOT';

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
  COMPLETED: 'capture.record.completed',
} as const;

const ARTIFACT_AUDIT = {
  ENTITY_TYPE: 'evidence_artifact',
  DOWNLOADED: 'capture.artifact.downloaded',
} as const;

const OUTBOX_TOPIC = {
  CAPTURE_COMPLETED: 'capture.completed',
  CAPTURE_COMPLETED_EMAIL: 'email.capture-completed',
  CAPTURE_FAILED_EMAIL: 'email.capture-failed',
} as const;

@Injectable()
export class CaptureRepositoryImpl
  implements CaptureRepository, ArtifactDownloadAudit
{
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

  async recordArtifactDownload(download: ArtifactDownload): Promise<void> {
    await this.db.transaction(async (tx) => {
      await this.auditTrail.record(tx, {
        userId: download.userId,
        action: ARTIFACT_AUDIT.DOWNLOADED,
        entityType: ARTIFACT_AUDIT.ENTITY_TYPE,
        entityId: String(download.artifactId),
        correlationId: randomUUID(),
      });
    });
  }

  async failWithCreditRefund(
    recordId: number,
    failureReason: string,
    correlationId: string,
  ): Promise<boolean> {
    return this.db.transaction(async (tx) => {
      const failedRecord = await this.markFailedWithCreditRefund(
        tx,
        recordId,
        failureReason,
        correlationId,
      );
      return failedRecord !== null;
    });
  }

  async failWithCreditRefundAndEmail(
    failure: NotifiedCaptureFailure,
  ): Promise<boolean> {
    return this.db.transaction(async (tx) => {
      const failedRecord = await this.markFailedWithCreditRefund(
        tx,
        failure.recordId,
        failure.failureReason,
        failure.correlationId,
      );
      if (!failedRecord) {
        return false;
      }

      await tx.insert(outboxMessages).values({
        topic: OUTBOX_TOPIC.CAPTURE_FAILED_EMAIL,
        payload: {
          email: failure.recipientEmail,
          fullName: failedRecord.responsibleName,
          recordId: failedRecord.id,
          title: failedRecord.title,
          siteUrl: failedRecord.siteUrl,
          failureReason: failure.failureReason,
        },
        correlationId: failure.correlationId,
      });
      return true;
    });
  }

  async completeForPostProcessing(
    completion: CaptureCompletion,
  ): Promise<ContentRecord | null> {
    return this.db.transaction(async (tx) => {
      const [completedRecord] = await tx
        .update(contentRecords)
        .set({
          status: RECORD_STATUS.PROCESSING,
          finishedAt: completion.finishedAt,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(contentRecords.id, completion.recordId),
            eq(contentRecords.status, RECORD_STATUS.IN_PROGRESS),
          ),
        )
        .returning();
      if (!completedRecord) {
        return null;
      }

      const screenshots = await this.listScreenshots(tx, completedRecord.id);
      await tx.insert(outboxMessages).values([
        {
          topic: OUTBOX_TOPIC.CAPTURE_COMPLETED,
          payload: {
            recordId: completedRecord.id,
            userId: completedRecord.userId,
            title: completedRecord.title,
            siteUrl: completedRecord.siteUrl,
            startedAt: completedRecord.startedAt?.toISOString() ?? null,
            finishedAt: completion.finishedAt.toISOString(),
          },
          correlationId: completion.correlationId,
        },
        {
          topic: OUTBOX_TOPIC.CAPTURE_COMPLETED_EMAIL,
          payload: {
            email: completion.recipientEmail,
            fullName: completedRecord.responsibleName,
            recordId: completedRecord.id,
            title: completedRecord.title,
            siteUrl: completedRecord.siteUrl,
            startedAt: completedRecord.startedAt?.toISOString() ?? null,
            finishedAt: completion.finishedAt.toISOString(),
            screenshots,
          },
          correlationId: completion.correlationId,
        },
      ]);
      await this.auditTrail.record(tx, {
        userId: completedRecord.userId,
        action: RECORD_AUDIT.COMPLETED,
        entityType: RECORD_AUDIT.ENTITY_TYPE,
        entityId: String(completedRecord.id),
        correlationId: completion.correlationId,
      });
      return this.toContentRecord(completedRecord);
    });
  }

  async hasScreenshots(recordId: number): Promise<boolean> {
    const [screenshot] = await this.db
      .select({ id: evidenceArtifacts.id })
      .from(evidenceArtifacts)
      .where(this.isScreenshotOf(recordId))
      .limit(1);
    return screenshot !== undefined;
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

  async listPageByUser(
    userId: number,
    page: CaptureListPage,
  ): Promise<ListedCaptureRecords> {
    const isOwnedByUser = eq(contentRecords.userId, userId);
    const [rows, total] = await Promise.all([
      this.db
        .select({
          id: contentRecords.id,
          title: contentRecords.title,
          status: contentRecords.status,
          startedAt: contentRecords.startedAt,
          finishedAt: contentRecords.finishedAt,
          screenshotCount: this.db.$count(
            evidenceArtifacts,
            this.isScreenshotOf(contentRecords.id),
          ),
        })
        .from(contentRecords)
        .where(isOwnedByUser)
        .orderBy(desc(contentRecords.createdAt), desc(contentRecords.id))
        .limit(page.limit)
        .offset(page.offset),
      this.db.$count(contentRecords, isOwnedByUser),
    ]);
    const records = rows.map((row) => ({
      ...row,
      status: row.status as CaptureStatus,
    }));
    return { records, total };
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

  private async markFailedWithCreditRefund(
    tx: Transaction,
    recordId: number,
    failureReason: string,
    correlationId: string,
  ): Promise<ContentRecordRow | null> {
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
      .returning();
    if (!failedRecord) {
      return null;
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
    return failedRecord;
  }

  private async listScreenshots(tx: Transaction, recordId: number) {
    return tx
      .select({
        fileName: evidenceArtifacts.fileName,
        sourceUrl: evidenceArtifacts.sourceUrl,
        sha256: evidenceArtifacts.sha256,
      })
      .from(evidenceArtifacts)
      .where(this.isScreenshotOf(recordId))
      .orderBy(asc(evidenceArtifacts.createdAt), asc(evidenceArtifacts.id));
  }

  private isScreenshotOf(recordId: number | typeof contentRecords.id) {
    return and(
      eq(evidenceArtifacts.recordId, recordId),
      eq(evidenceArtifacts.artifactType, SCREENSHOT_ARTIFACT_TYPE),
    );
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
