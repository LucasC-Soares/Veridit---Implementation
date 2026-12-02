export const EVIDENCE_ARTIFACTS_REPOSITORY = Symbol(
  'EVIDENCE_ARTIFACTS_REPOSITORY',
);

export interface NewEvidenceArtifact {
  recordId: number;
  objectKey: string;
  artifactType: string;
  sha256: string;
  sizeBytes: number;
  sourceUrl: string | null;
  contentType: string;
  fileName: string;
}

export interface EvidenceArtifact extends NewEvidenceArtifact {
  id: number;
  createdAt: Date;
}

export interface ListedEvidenceArtifact {
  id: number;
  artifactType: string;
  fileName: string;
  sizeBytes: number;
  sha256: string;
  sourceUrl: string | null;
  createdAt: Date;
}

export interface DownloadableEvidenceArtifact {
  id: number;
  recordId: number;
  objectKey: string;
  sha256: string;
  contentType: string;
}

export interface EvidenceArtifactsRepository {
  register(artifact: NewEvidenceArtifact): Promise<EvidenceArtifact>;
  listByRecord(recordId: number): Promise<ListedEvidenceArtifact[]>;
  findDownloadableById(
    id: number,
  ): Promise<DownloadableEvidenceArtifact | null>;
}
