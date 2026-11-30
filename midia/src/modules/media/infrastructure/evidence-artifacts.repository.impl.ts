import { Inject, Injectable } from '@nestjs/common';
import { asc, eq } from 'drizzle-orm';
import { DATABASE } from '../../../database/database.module';
import { Database } from '../../../database/database.types';
import { evidenceArtifacts } from '../../../database/schema';
import {
  EvidenceArtifact,
  EvidenceArtifactsRepository,
  ListedEvidenceArtifact,
  NewEvidenceArtifact,
} from '../domain/evidence-artifacts.repository';

@Injectable()
export class EvidenceArtifactsRepositoryImpl implements EvidenceArtifactsRepository {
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
}
