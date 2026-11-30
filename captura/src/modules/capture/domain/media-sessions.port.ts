export const MEDIA_SESSIONS = Symbol('MEDIA_SESSIONS');
export const EGRESS_POLICY = Symbol('EGRESS_POLICY');

export interface MediaSessionViewport {
  width: number;
  height: number;
}

export interface MediaSessionMetadata {
  browserVersion: string;
  userAgent: string;
  viewport: MediaSessionViewport;
}

export type MediaSessionOpening =
  | { isOpen: true; metadata: MediaSessionMetadata }
  | { isOpen: false; failureReason: string; isMediaUnavailable: boolean };

export interface MediaRequestFailure {
  failureReason: string;
  isMediaUnavailable: boolean;
}

export interface CapturedScreenshot {
  id: number;
  fileName: string;
  sizeBytes: number;
  sha256: string;
  sourceUrl: string;
}

export type MediaScreenshotCapture =
  | { isCaptured: true; screenshot: CapturedScreenshot }
  | ({ isCaptured: false } & MediaRequestFailure);

export type MediaSessionPreview =
  | { isAvailable: true; jpeg: Buffer }
  | ({ isAvailable: false } & MediaRequestFailure);

export type CaptureInput =
  | { kind: 'click'; x: number; y: number }
  | { kind: 'scroll'; deltaX: number; deltaY: number }
  | { kind: 'type'; text: string }
  | { kind: 'key'; key: string }
  | { kind: 'back' };

export type MediaSessionInput =
  { isApplied: true } | ({ isApplied: false } & MediaRequestFailure);

export type MediaSessionClosing =
  { isClosed: true } | ({ isClosed: false } & MediaRequestFailure);

export interface RecordArtifact {
  id: number;
  artifactType: string;
  fileName: string;
  sizeBytes: number;
  sha256: string;
  sourceUrl: string | null;
  createdAt: string;
}

export type MediaRecordArtifacts =
  | { isListed: true; artifacts: RecordArtifact[] }
  | ({ isListed: false } & MediaRequestFailure);

export interface MediaSessions {
  open(recordId: number, siteUrl: string): Promise<MediaSessionOpening>;
  captureScreenshot(recordId: number): Promise<MediaScreenshotCapture>;
  preview(recordId: number): Promise<MediaSessionPreview>;
  sendInput(recordId: number, input: CaptureInput): Promise<MediaSessionInput>;
  close(recordId: number): Promise<MediaSessionClosing>;
  listArtifacts(recordId: number): Promise<MediaRecordArtifacts>;
}

export interface EgressPolicy {
  validate(url: string): Promise<void>;
}
