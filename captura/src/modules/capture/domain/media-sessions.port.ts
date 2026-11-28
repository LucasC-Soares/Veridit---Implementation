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

export interface MediaSessions {
  open(recordId: number, siteUrl: string): Promise<MediaSessionOpening>;
}

export interface EgressPolicy {
  validate(url: string): Promise<void>;
}
