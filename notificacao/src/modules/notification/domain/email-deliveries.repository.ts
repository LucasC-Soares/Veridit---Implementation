export const EMAIL_DELIVERIES_REPOSITORY = Symbol(
  'EMAIL_DELIVERIES_REPOSITORY',
);

export const EMAIL_DELIVERY_STATUS = {
  PENDING: 'PENDING',
  SENT: 'SENT',
} as const;

export interface EmailDeliveryKey {
  messageId: string;
  recipient: string;
}

export interface PendingEmailDelivery extends EmailDeliveryKey {
  template: string;
}

export interface EmailDeliveriesRepository {
  registerPendingDelivery(delivery: PendingEmailDelivery): Promise<void>;
  wasSent(delivery: EmailDeliveryKey): Promise<boolean>;
  markAsSent(delivery: EmailDeliveryKey, sentAt: Date): Promise<void>;
}
