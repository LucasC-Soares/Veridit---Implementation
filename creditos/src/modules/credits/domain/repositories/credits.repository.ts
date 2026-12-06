import { CreditPackage } from '../entities/credit-package.entity';
import { CreditPurchase } from '../entities/credit-purchase.entity';
import { PaymentCharge, PaymentMethod } from '../payment-provider.port';

export const CREDITS_REPOSITORY = Symbol('CREDITS_REPOSITORY');

export type CreatePurchaseData = {
  userId: number;
  packageId: number;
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
  totalCents: number;
};

export type CreditPurchasePayment = {
  id: number;
  packageId: number;
  totalCents: number;
  status: string;
  createdAt: Date;
  paymentMethod: string | null;
  providerPaymentId: string | null;
  pixCopyPaste: string | null;
  pixQrCodeBase64: string | null;
  checkoutUrl: string | null;
  expiresAt: Date | null;
  paidAt: Date | null;
  grantedCredits: number | null;
};

export interface CreditsRepository {
  listPackages(): Promise<CreditPackage[]>;
  getBalance(userId: number): Promise<number>;
  findPackage(id: number): Promise<CreditPackage | null>;
  createPurchase(data: CreatePurchaseData): Promise<CreditPurchase>;
  findUserPurchasePayment(
    purchaseId: number,
    userId: number,
  ): Promise<CreditPurchasePayment | null>;
  saveChargeOfAwaitingPurchase(
    purchaseId: number,
    method: PaymentMethod,
    charge: PaymentCharge,
  ): Promise<boolean>;
  confirmAwaitingPurchasePayment(providerPaymentId: string): Promise<boolean>;
  listAwaitingProviderPaymentIds(): Promise<string[]>;
  expireOverdueAwaitingPurchases(now: Date): Promise<number>;
}
