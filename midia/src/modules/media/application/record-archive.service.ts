import { Inject, Injectable } from '@nestjs/common';
import archiver, { Archiver } from 'archiver';
import { createHash, randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import { ObservabilityService } from '../../../shared/infrastructure/observability/observability.service';
import {
  OBJECT_STORAGE,
  ObjectStorage,
} from '../../../shared/infrastructure/storage/object-storage.port';
import { NewEvidenceArtifact } from '../domain/evidence-artifacts.repository';
import { CompletedRecord } from './record-report.service';

export const RECORD_ARCHIVE_ARTIFACTS = Symbol('RECORD_ARCHIVE_ARTIFACTS');

const ARTIFACT_TYPE = {
  SCREENSHOT: 'SCREENSHOT',
  REPORT: 'REPORT',
  ZIP: 'ZIP',
} as const;

const ARCHIVED_ARTIFACT_TYPES: readonly string[] = [
  ARTIFACT_TYPE.SCREENSHOT,
  ARTIFACT_TYPE.REPORT,
];

const ARCHIVE_FORMAT = 'zip';
const ARCHIVE_CONTENT_TYPE = 'application/zip';
const SCREENSHOTS_FOLDER = 'telas';
const RECORD_METADATA_FILE_NAME = 'registro.json';
const CHECKSUMS_FILE_NAME = 'SHA256SUMS.txt';
const JSON_INDENTATION = 2;

export interface StoredEvidenceArtifact {
  artifactType: string;
  objectKey: string;
  fileName: string;
  sizeBytes: number;
  sha256: string;
  sourceUrl: string | null;
}

export interface RecordArchiveArtifacts {
  listStoredByRecord(recordId: number): Promise<StoredEvidenceArtifact[]>;
  registerArchiveOfProcessedRecord(
    archive: NewEvidenceArtifact,
    correlationId: string,
  ): Promise<void>;
}

interface ArchiveEntry {
  name: string;
  sizeBytes: number;
  sha256: string;
  open: () => Promise<Readable | Buffer>;
}

@Injectable()
export class RecordArchiveService {
  constructor(
    @Inject(RECORD_ARCHIVE_ARTIFACTS)
    private readonly artifacts: RecordArchiveArtifacts,
    @Inject(OBJECT_STORAGE) private readonly storage: ObjectStorage,
    private readonly observability: ObservabilityService,
  ) {}

  async generate(
    record: CompletedRecord,
    correlationId: string,
  ): Promise<void> {
    const recordArtifacts = await this.artifacts.listStoredByRecord(
      record.recordId,
    );
    if (this.hasArchive(recordArtifacts)) {
      this.observability.log('Arquivo ZIP do registro já gerado.', {
        recordId: record.recordId,
        correlationId,
      });
      return;
    }

    const archivedArtifacts = recordArtifacts.filter((artifact) =>
      ARCHIVED_ARTIFACT_TYPES.includes(artifact.artifactType),
    );
    const evidenceEntries = archivedArtifacts.map((artifact) =>
      this.evidenceEntryOf(artifact),
    );
    const metadataEntry = this.recordMetadataEntry(record, archivedArtifacts);
    const entries = [...evidenceEntries, metadataEntry];
    const checksumsEntry = this.checksumsEntry(entries);

    const archiveId = randomUUID();
    const objectKey = `records/${record.recordId}/archives/${archiveId}.zip`;
    const archive = archiver(ARCHIVE_FORMAT);
    const [storedArchive] = await Promise.all([
      this.storage.put(objectKey, archive),
      this.appendEntries(archive, [...entries, checksumsEntry]),
    ]);

    await this.artifacts.registerArchiveOfProcessedRecord(
      {
        recordId: record.recordId,
        objectKey,
        artifactType: ARTIFACT_TYPE.ZIP,
        sha256: storedArchive.sha256,
        sizeBytes: storedArchive.sizeBytes,
        sourceUrl: null,
        contentType: ARCHIVE_CONTENT_TYPE,
        fileName: `veridit-registro-${record.recordId}.zip`,
      },
      correlationId,
    );
    await this.storage.applyRetention(objectKey);

    this.observability.log('Arquivo ZIP do registro gerado.', {
      recordId: record.recordId,
      archiveId,
      files: entries.length + 1,
      correlationId,
    });
  }

  private hasArchive(recordArtifacts: StoredEvidenceArtifact[]): boolean {
    return recordArtifacts.some(
      (artifact) => artifact.artifactType === ARTIFACT_TYPE.ZIP,
    );
  }

  private evidenceEntryOf(artifact: StoredEvidenceArtifact): ArchiveEntry {
    return {
      name: this.archivedNameOf(artifact),
      sizeBytes: artifact.sizeBytes,
      sha256: artifact.sha256,
      open: () => this.storage.get(artifact.objectKey),
    };
  }

  private archivedNameOf(artifact: StoredEvidenceArtifact): string {
    if (artifact.artifactType === ARTIFACT_TYPE.SCREENSHOT) {
      return `${SCREENSHOTS_FOLDER}/${artifact.fileName}`;
    }
    return artifact.fileName;
  }

  private recordMetadataEntry(
    record: CompletedRecord,
    archivedArtifacts: StoredEvidenceArtifact[],
  ): ArchiveEntry {
    const metadata = {
      recordId: record.recordId,
      userId: record.userId,
      title: record.title,
      siteUrl: record.siteUrl,
      startedAt: record.startedAt?.toISOString() ?? null,
      finishedAt: record.finishedAt.toISOString(),
      generatedAt: new Date().toISOString(),
      files: archivedArtifacts.map((artifact) => ({
        name: this.archivedNameOf(artifact),
        type: artifact.artifactType,
        sizeBytes: artifact.sizeBytes,
        sha256: artifact.sha256,
        sourceUrl: artifact.sourceUrl,
      })),
    };
    return this.generatedEntry(
      RECORD_METADATA_FILE_NAME,
      JSON.stringify(metadata, null, JSON_INDENTATION),
    );
  }

  private checksumsEntry(entries: ArchiveEntry[]): ArchiveEntry {
    const checksumLines = entries.flatMap((entry) => [
      `# ${entry.name}: ${entry.sizeBytes} bytes`,
      `${entry.sha256}  ${entry.name}`,
    ]);
    return this.generatedEntry(
      CHECKSUMS_FILE_NAME,
      `${checksumLines.join('\n')}\n`,
    );
  }

  private generatedEntry(name: string, text: string): ArchiveEntry {
    const content = Buffer.from(text, 'utf8');
    return {
      name,
      sizeBytes: content.byteLength,
      sha256: createHash('sha256').update(content).digest('hex'),
      open: () => Promise.resolve(content),
    };
  }

  private async appendEntries(
    archive: Archiver,
    entries: ArchiveEntry[],
  ): Promise<void> {
    try {
      for (const entry of entries) {
        archive.append(await entry.open(), { name: entry.name });
      }
      await archive.finalize();
    } catch (error) {
      archive.destroy(error instanceof Error ? error : undefined);
      throw error;
    }
  }
}
