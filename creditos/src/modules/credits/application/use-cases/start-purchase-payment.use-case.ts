import { Injectable } from '@nestjs/common';
import {
  CreditPurchasePaymentResponseDto,
  StartPurchasePaymentDto,
} from '../dtos/credit.dto';
import { CreditsService } from '../services/credits.service';

@Injectable()
export class StartPurchasePaymentUseCase {
  constructor(private readonly service: CreditsService) {}

  async execute(
    userId: number,
    purchaseId: number,
    input: StartPurchasePaymentDto,
  ): Promise<CreditPurchasePaymentResponseDto> {
    return {
      success: true,
      data: await this.service.startPayment(userId, purchaseId, input.method),
      message: 'Cobrança gerada e aguardando pagamento.',
    };
  }
}
