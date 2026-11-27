import { Inject, Injectable } from '@nestjs/common';
import { asc, eq } from 'drizzle-orm';
import { DATABASE } from '../../../../database/database.module';
import { Database } from '../../../../database/database.types';
import { contentRecords } from '../../../../database/schema';
import {
  CaptureStatus,
  ContentRecord,
} from '../../domain/entities/content-record.entity';
import { CaptureRepository } from '../../domain/repositories/capture.repository';

type ContentRecordRow = typeof contentRecords.$inferSelect;

@Injectable()
export class CaptureRepositoryImpl implements CaptureRepository {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  async create(record: ContentRecord): Promise<ContentRecord> {
    const [row] = await this.db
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
    return this.toContentRecord(row);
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
