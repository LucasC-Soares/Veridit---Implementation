import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PURCHASE_STATUS } from '../../domain/entities/credit-purchase.entity';
import { CreditPurchasePaymentResponseDto } from '../dtos/credit.dto';
import { CreditsService } from '../services/credits.service';
import { PaymentConfirmationService } from '../services/payment-confirmation.service';

export const SANDBOX_PAYMENT_APPROVAL = Symbol('SANDBOX_PAYMENT_APPROVAL');

export interface SandboxPaymentApproval {
  approvePayment(providerPaymentId: string): void;
}

@Injectable()
export class ApproveSandboxPaymentUseCase {
  constructor(
    @Inject(SANDBOX_PAYMENT_APPROVAL)
    private readonly sandboxPaymentApproval: SandboxPaymentApproval | null,
    private readonly service: CreditsService,
    private readonly paymentConfirmation: PaymentConfirmationService,
  ) {}

  async execute(
    userId: number,
    purchaseId: number,
  ): Promise<CreditPurchasePaymentResponseDto> {
    if (!this.sandboxPaymentApproval)
      throw new NotFoundException('Aprovação simulada indisponível.');

    const purchasePayment = await this.service.getPurchasePayment(
      userId,
      purchaseId,
    );
    if (purchasePayment.status !== PURCHASE_STATUS.AWAITING_PAYMENT)
      throw new ConflictException('A compra não aceita mais pagamento.');
    if (!purchasePayment.providerPaymentId)
      throw new ConflictException('O pagamento da compra não foi iniciado.');

    this.sandboxPaymentApproval.approvePayment(
      purchasePayment.providerPaymentId,
    );
    await this.paymentConfirmation.confirmApprovedPayment(
      purchasePayment.providerPaymentId,
    );
    return {
      success: true,
      data: await this.service.getPurchasePayment(userId, purchaseId),
      message: 'Pagamento simulado aprovado.',
    };
  }
}
