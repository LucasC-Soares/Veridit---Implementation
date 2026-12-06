export const RECORD_STATUS = {
  IN_PROGRESS: 'IN_PROGRESS',
  PROCESSING: 'PROCESSING',
  COMPLETED: 'COMPLETED',
  FAILED: 'FAILED',
} as const;

export type CaptureStatus = (typeof RECORD_STATUS)[keyof typeof RECORD_STATUS];

export class ContentRecord {
  public responsibleName: string | null = null;
  public browserVersion: string | null = null;
  public userAgent: string | null = null;
  public viewport: string | null = null;
  public failureReason: string | null = null;
  public startedAt: Date | null = null;
  public finishedAt: Date | null = null;
  public updatedAt = new Date();

  constructor(
    readonly id: number,
    readonly userId: number,
    readonly title: string,
    readonly siteUrl: string,
    public status: CaptureStatus = RECORD_STATUS.IN_PROGRESS,
    public details: Record<string, unknown> | null = null,
    readonly createdAt = new Date(),
  ) {}
}
