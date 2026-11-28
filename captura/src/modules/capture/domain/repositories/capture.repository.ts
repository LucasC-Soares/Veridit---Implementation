import { ContentRecord } from '../entities/content-record.entity';

export const CAPTURE_REPOSITORY = Symbol('CAPTURE_REPOSITORY');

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
  findById(id: number): Promise<ContentRecord | null>;
  listByUser(userId: number): Promise<ContentRecord[]>;
  update(record: ContentRecord): Promise<ContentRecord>;
}
