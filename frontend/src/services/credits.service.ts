import { z } from 'zod';
import { request } from '@/lib/api/client';
import type {
  CreditBilling,
  CreditPackage,
  CreditPurchase,
  CreditPurchasePayment,
  PaymentMethod,
} from '@/types/veridit';

const packageSchema = z.object({
  id: z.number(),
  name: z.string(),
  credits: z.number(),
  pricePerCreditCents: z.number(),
  benefitsDescription: z.string(),
});

const purchaseSchema = z.object({
  id: z.number(),
  packageId: z.number(),
  totalCents: z.number(),
  status: z.string(),
  createdAt: z.string(),
});

const purchasePaymentSchema = purchaseSchema.extend({
  paymentMethod: z.enum(['PIX', 'MERCADO_PAGO']).nullable(),
  providerPaymentId: z.string().nullable(),
  pixCopyPaste: z.string().nullable(),
  pixQrCodeBase64: z.string().nullable(),
  checkoutUrl: z.string().nullable(),
  expiresAt: z.string().nullable(),
  paidAt: z.string().nullable(),
  grantedCredits: z.number().nullable(),
});

const balanceSchema = z.object({
  balance: z.number(),
});

export const creditsService = {
  listPackages: () =>
    request<CreditPackage[]>('/credits/packages', z.array(packageSchema)),
  getBalance: () => request('/credits/balance', balanceSchema),
  createPurchase: (packageId: number, billing: CreditBilling) =>
    request<CreditPurchase>('/credits/purchases', purchaseSchema, {
      method: 'POST',
      body: JSON.stringify({ packageId, ...billing }),
    }),
  startPayment: (purchaseId: number, method: PaymentMethod) =>
    request<CreditPurchasePayment>(
      `/credits/purchases/${purchaseId}/payments`,
      purchasePaymentSchema,
      {
        method: 'POST',
        body: JSON.stringify({ method }),
      },
    ),
  getPurchase: (purchaseId: number) =>
    request<CreditPurchasePayment>(
      `/credits/purchases/${purchaseId}`,
      purchasePaymentSchema,
    ),
  approveSandboxPayment: (purchaseId: number) =>
    request<CreditPurchasePayment>(
      `/credits/purchases/${purchaseId}/sandbox-approval`,
      purchasePaymentSchema,
      { method: 'POST' },
    ),
};
