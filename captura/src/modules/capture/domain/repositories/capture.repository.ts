import { ContentRecord } from '../entities/content-record.entity';

export const CAPTURE_REPOSITORY = Symbol('CAPTURE_REPOSITORY');

export interface CaptureCompletion {
  recordId: number;
  finishedAt: Date;
  recipientEmail: string;
  correlationId: string;
}

export interface NotifiedCaptureFailure {
  recordId: number;
  failureReason: string;
  recipientEmail: string;
  correlationId: string;
}

export interface CaptureRepository {
  startWithCreditDebit(
    record: ContentRecord,
    correlationId: string,
  ): Promise<ContentRecord | null>;
  failWithCreditRefund(
    recordId: number,
    failureReason: string,
    correlationId: string,
  ): Promise<boolean>;
  failWithCreditRefundAndEmail(
    failure: NotifiedCaptureFailure,
  ): Promise<boolean>;
  completeForPostProcessing(
    completion: CaptureCompletion,
  ): Promise<ContentRecord | null>;
  hasScreenshots(recordId: number): Promise<boolean>;
  findById(id: number): Promise<ContentRecord | null>;
  listByUser(userId: number): Promise<ContentRecord[]>;
  update(record: ContentRecord): Promise<ContentRecord>;
}
