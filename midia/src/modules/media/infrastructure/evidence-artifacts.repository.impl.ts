import { Inject, Injectable } from '@nestjs/common';
import { asc, eq } from 'drizzle-orm';
import { DATABASE } from '../../../database/database.module';
import { Database } from '../../../database/database.types';
import { evidenceArtifacts, outboxMessages } from '../../../database/schema';
import {
  RecordArchiveArtifacts,
  StoredEvidenceArtifact,
} from '../application/record-archive.service';
import {
  DownloadableEvidenceArtifact,
  EvidenceArtifact,
  EvidenceArtifactsRepository,
  ListedEvidenceArtifact,
  NewEvidenceArtifact,
} from '../domain/evidence-artifacts.repository';

const RECORD_PROCESSED_TOPIC = 'media.record-processed';

@Injectable()
export class EvidenceArtifactsRepositoryImpl
  implements EvidenceArtifactsRepository, RecordArchiveArtifacts
{
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  async register(artifact: NewEvidenceArtifact): Promise<EvidenceArtifact> {
    const [registeredArtifact] = await this.db
      .insert(evidenceArtifacts)
      .values({
        recordId: artifact.recordId,
        objectKey: artifact.objectKey,
        artifactType: artifact.artifactType,
        sha256: artifact.sha256,
        sizeBytes: artifact.sizeBytes,
        sourceUrl: artifact.sourceUrl,
        contentType: artifact.contentType,
        fileName: artifact.fileName,
      })
      .returning();
    return registeredArtifact;
  }

  listByRecord(recordId: number): Promise<ListedEvidenceArtifact[]> {
    return this.db
      .select({
        id: evidenceArtifacts.id,
        artifactType: evidenceArtifacts.artifactType,
        fileName: evidenceArtifacts.fileName,
        sizeBytes: evidenceArtifacts.sizeBytes,
        sha256: evidenceArtifacts.sha256,
        sourceUrl: evidenceArtifacts.sourceUrl,
        createdAt: evidenceArtifacts.createdAt,
      })
      .from(evidenceArtifacts)
      .where(eq(evidenceArtifacts.recordId, recordId))
      .orderBy(asc(evidenceArtifacts.createdAt), asc(evidenceArtifacts.id));
  }

  async findDownloadableById(
    id: number,
  ): Promise<DownloadableEvidenceArtifact | null> {
    const [artifact] = await this.db
      .select({
        id: evidenceArtifacts.id,
        recordId: evidenceArtifacts.recordId,
        objectKey: evidenceArtifacts.objectKey,
        sha256: evidenceArtifacts.sha256,
        contentType: evidenceArtifacts.contentType,
      })
      .from(evidenceArtifacts)
      .where(eq(evidenceArtifacts.id, id))
      .limit(1);
    return artifact ?? null;
  }

  listStoredByRecord(recordId: number): Promise<StoredEvidenceArtifact[]> {
    return this.db
      .select({
        artifactType: evidenceArtifacts.artifactType,
        objectKey: evidenceArtifacts.objectKey,
        fileName: evidenceArtifacts.fileName,
        sizeBytes: evidenceArtifacts.sizeBytes,
        sha256: evidenceArtifacts.sha256,
        sourceUrl: evidenceArtifacts.sourceUrl,
      })
      .from(evidenceArtifacts)
      .where(eq(evidenceArtifacts.recordId, recordId))
      .orderBy(asc(evidenceArtifacts.createdAt), asc(evidenceArtifacts.id));
  }

  async registerArchiveOfProcessedRecord(
    archive: NewEvidenceArtifact,
    correlationId: string,
  ): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx.insert(evidenceArtifacts).values({
        recordId: archive.recordId,
        objectKey: archive.objectKey,
        artifactType: archive.artifactType,
        sha256: archive.sha256,
        sizeBytes: archive.sizeBytes,
        sourceUrl: archive.sourceUrl,
        contentType: archive.contentType,
        fileName: archive.fileName,
      });
      await tx.insert(outboxMessages).values({
        topic: RECORD_PROCESSED_TOPIC,
        payload: { recordId: archive.recordId },
        correlationId,
      });
    });
  }
}
