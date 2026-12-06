import {
  Inject,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiResponse } from '../../../../shared/types';
import {
  NotificationHeaders,
  PAYMENT_PROVIDER,
  PaymentProvider,
} from '../../domain/payment-provider.port';
import { PaymentConfirmationService } from '../services/payment-confirmation.service';

const PAYMENT_WEBHOOK_PROVIDERS = ['mercado-pago', 'sandbox'];

@Injectable()
export class HandlePaymentNotificationUseCase {
  constructor(
    @Inject(PAYMENT_PROVIDER)
    private readonly paymentProvider: PaymentProvider,
    private readonly paymentConfirmation: PaymentConfirmationService,
  ) {}

  async execute(
    provider: string,
    headers: NotificationHeaders,
    body: unknown,
  ): Promise<ApiResponse<null>> {
    if (!PAYMENT_WEBHOOK_PROVIDERS.includes(provider))
      throw new NotFoundException('Provedor de pagamento não encontrado.');

    const providerPaymentId = this.paymentProvider.verifyNotification(
      headers,
      body,
    );
    if (!providerPaymentId)
      throw new UnauthorizedException(
        'Assinatura da notificação de pagamento inválida.',
      );

    await this.paymentConfirmation.confirmApprovedPayment(providerPaymentId);
    return {
      success: true,
      data: null,
      message: 'Notificação de pagamento recebida.',
    };
  }
}
