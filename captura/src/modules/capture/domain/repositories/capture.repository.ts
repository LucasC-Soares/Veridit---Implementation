import {
  CaptureStatus,
  ContentRecord,
} from '../entities/content-record.entity';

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

export interface CaptureListPage {
  offset: number;
  limit: number;
}

export interface ListedCaptureRecord {
  id: number;
  title: string;
  status: CaptureStatus;
  startedAt: Date | null;
  finishedAt: Date | null;
  screenshotCount: number;
}

export interface ListedCaptureRecords {
  records: ListedCaptureRecord[];
  total: number;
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
  listPageByUser(
    userId: number,
    page: CaptureListPage,
  ): Promise<ListedCaptureRecords>;
  update(record: ContentRecord): Promise<ContentRecord>;
}
