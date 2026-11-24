import { Inject, Injectable } from '@nestjs/common';
import {
  CREDITS_REPOSITORY,
  CreditsRepository,
} from '../../domain/repositories/credits.repository';
import {
  PAYMENT_PROVIDER,
  PaymentProvider,
  PROVIDER_PAYMENT_STATUS,
} from '../../domain/payment-provider.port';

@Injectable()
export class PaymentConfirmationService {
  constructor(
    @Inject(CREDITS_REPOSITORY) private readonly repository: CreditsRepository,
    @Inject(PAYMENT_PROVIDER)
    private readonly paymentProvider: PaymentProvider,
  ) {}

  async confirmApprovedPayment(providerPaymentId: string): Promise<boolean> {
    const providerStatus =
      await this.paymentProvider.fetchStatus(providerPaymentId);
    const isApprovedByProvider =
      providerStatus === PROVIDER_PAYMENT_STATUS.APPROVED;
    if (!isApprovedByProvider) return false;

    return this.repository.confirmAwaitingPurchasePayment(providerPaymentId);
  }
}
