import { Injectable } from '@nestjs/common';
import { CreditPurchasePaymentResponseDto } from '../dtos/credit.dto';
import { CreditsService } from '../services/credits.service';

@Injectable()
export class GetCreditPurchaseUseCase {
  constructor(private readonly service: CreditsService) {}

  async execute(
    userId: number,
    purchaseId: number,
  ): Promise<CreditPurchasePaymentResponseDto> {
    return {
      success: true,
      data: await this.service.getPurchasePayment(userId, purchaseId),
      message: 'Compra de créditos retornada com sucesso.',
    };
  }
}
