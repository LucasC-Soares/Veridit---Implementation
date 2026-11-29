export type RecordStatus =
  'QUEUED' | 'CAPTURING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';

export type ApiResponse<T> = {
  success: boolean;
  data: T;
  message?: string;
};

export type User = {
  id: number;
  name: string;
  email: string;
  role: 'LAWYER' | 'COMMON';
};

export type CreditPackage = {
  id: number;
  name: string;
  credits: number;
  pricePerCreditCents: number;
  benefitsDescription: string;
};

export type CreditBilling = {
  fullName: string;
  email: string;
  phone: string;
  cpf: string;
  postalCode: string;
  address: string;
  number: string;
  complement?: string;
  neighborhood: string;
  city: string;
  state: string;
};

export type CreditPurchase = {
  id: number;
  packageId: number;
  totalCents: number;
  status: string;
  createdAt: string;
};

export type PaymentMethod = 'PIX' | 'MERCADO_PAGO';

export type CreditPurchasePayment = CreditPurchase & {
  paymentMethod: PaymentMethod | null;
  providerPaymentId: string | null;
  pixCopyPaste: string | null;
  pixQrCodeBase64: string | null;
  checkoutUrl: string | null;
  expiresAt: string | null;
  paidAt: string | null;
  grantedCredits: number | null;
};

export type CaptureStatus =
  'IN_PROGRESS' | 'PROCESSING' | 'COMPLETED' | 'FAILED';

export type CaptureRecord = {
  id: number;
  title: string;
  siteUrl: string;
  status: CaptureStatus;
  failureReason: string | null;
  startedAt: string | null;
  finishedAt: string | null;
};

export type CapturedScreenshot = {
  id: number;
  fileName: string;
  sizeBytes: number;
  sha256: string;
  sourceUrl: string;
};

export type EvidenceRecord = {
  id: string;
  title: string;
  url: string;
  status: RecordStatus;
  progress?: number;
  createdAt: string;
};

export type CaptureInput =
  | { kind: 'click'; x: number; y: number }
  | { kind: 'scroll'; deltaX: number; deltaY: number }
  | { kind: 'type'; text: string }
  | { kind: 'key'; key: string }
  | { kind: 'back' };
