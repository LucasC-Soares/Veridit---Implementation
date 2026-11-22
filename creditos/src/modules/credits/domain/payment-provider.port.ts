import { CreditPurchase } from './entities/credit-purchase.entity';

export const PAYMENT_PROVIDER = Symbol('PAYMENT_PROVIDER');

export const PIX_EXPIRATION_MINUTES = 30;

export const PAYMENT_METHOD = {
  PIX: 'PIX',
  MERCADO_PAGO: 'MERCADO_PAGO',
} as const;

export type PaymentMethod =
  (typeof PAYMENT_METHOD)[keyof typeof PAYMENT_METHOD];

export const PROVIDER_PAYMENT_STATUS = {
  PENDING: 'PENDING',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
} as const;

export type ProviderPaymentStatus =
  (typeof PROVIDER_PAYMENT_STATUS)[keyof typeof PROVIDER_PAYMENT_STATUS];

export interface PaymentCharge {
  providerPaymentId: string;
  pixCopyPaste: string | null;
  pixQrCodeBase64: string | null;
  checkoutUrl: string | null;
  expiresAt: Date | null;
}

export type NotificationHeaders = Record<string, string | string[] | undefined>;

export interface PaymentProvider {
  createCharge(
    purchase: CreditPurchase,
    method: PaymentMethod,
  ): Promise<PaymentCharge>;
  fetchStatus(providerPaymentId: string): Promise<ProviderPaymentStatus>;
  verifyNotification(
    headers: NotificationHeaders,
    body: unknown,
  ): string | null;
}
