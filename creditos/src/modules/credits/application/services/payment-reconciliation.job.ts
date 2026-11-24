import {
  Inject,
  Injectable,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import {
  CREDITS_REPOSITORY,
  CreditsRepository,
} from '../../domain/repositories/credits.repository';
import { ObservabilityService } from '../../../../shared/infrastructure/observability/observability.service';
import { PaymentConfirmationService } from './payment-confirmation.service';

export const RECONCILIATION_INTERVAL_MS = 15 * 60 * 1000;

@Injectable()
export class PaymentReconciliationJob
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private reconciliationTimer?: NodeJS.Timeout;

  constructor(
    @Inject(CREDITS_REPOSITORY) private readonly repository: CreditsRepository,
    private readonly paymentConfirmation: PaymentConfirmationService,
    private readonly observability: ObservabilityService,
  ) {}

  onApplicationBootstrap(): void {
    this.reconciliationTimer = setInterval(
      () => void this.reconcileSafely(),
      RECONCILIATION_INTERVAL_MS,
    );
  }

  onModuleDestroy(): void {
    clearInterval(this.reconciliationTimer);
  }

  async reconcile(): Promise<void> {
    const confirmedPurchases = await this.confirmApprovedPendingPayments();
    const expiredPurchases =
      await this.repository.expireOverdueAwaitingPurchases(new Date());
    this.observability.log('credits.reconciliation.completed', {
      confirmedPurchases,
      expiredPurchases,
    });
  }

  private async reconcileSafely(): Promise<void> {
    try {
      await this.reconcile();
    } catch (error) {
      this.observability.error('credits.reconciliation.failed', {
        reason: error instanceof Error ? error.message : String(error),
      });
    }
  }

  private async confirmApprovedPendingPayments(): Promise<number> {
    const pendingPaymentIds =
      await this.repository.listAwaitingProviderPaymentIds();
    let confirmedPurchases = 0;
    for (const providerPaymentId of pendingPaymentIds) {
      const isConfirmed = await this.confirmPaymentSafely(providerPaymentId);
      if (isConfirmed) confirmedPurchases += 1;
    }
    return confirmedPurchases;
  }

  private async confirmPaymentSafely(
    providerPaymentId: string,
  ): Promise<boolean> {
    try {
      return await this.paymentConfirmation.confirmApprovedPayment(
        providerPaymentId,
      );
    } catch (error) {
      this.observability.error('credits.reconciliation.payment-failed', {
        providerPaymentId,
        reason: error instanceof Error ? error.message : String(error),
      });
      return false;
    }
  }
}
