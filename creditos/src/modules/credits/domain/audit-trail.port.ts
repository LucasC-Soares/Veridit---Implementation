export const AUDIT_TRAIL = Symbol('AUDIT_TRAIL');

export type AuditEvent = {
  userId: number;
  action: string;
  entityType: string;
  entityId: string;
  correlationId: string;
};

export interface AuditTrail<Transaction> {
  record(transaction: Transaction, event: AuditEvent): Promise<void>;
}
