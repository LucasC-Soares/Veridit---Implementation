import {
  Body,
  Controller,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Post,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { NotificationHeaders } from '../../domain/payment-provider.port';
import { HandlePaymentNotificationUseCase } from '../../application/use-cases/handle-payment-notification.use-case';

@ApiTags('Créditos')
@Controller('credits/webhooks')
export class PaymentWebhookController {
  constructor(
    private readonly handlePaymentNotificationUseCase: HandlePaymentNotificationUseCase,
  ) {}

  @Post(':provider')
  @HttpCode(HttpStatus.OK)
  receiveNotification(
    @Param('provider') provider: string,
    @Headers() headers: NotificationHeaders,
    @Body() body: unknown,
  ) {
    return this.handlePaymentNotificationUseCase.execute(
      provider,
      headers,
      body,
    );
  }
}
