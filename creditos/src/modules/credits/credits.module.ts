import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AccessTokenGuard } from '../access/infrastructure/guards/access-token.guard';
import { CreditsController } from './infrastructure/controllers/credits.controller';
import { CreditsService } from './application/services/credits.service';
import { ListCreditPackagesUseCase } from './application/use-cases/list-credit-packages.use-case';
import { CreateCreditPurchaseUseCase } from './application/use-cases/create-credit-purchase.use-case';
import { GetCreditBalanceUseCase } from './application/use-cases/get-credit-balance.use-case';
import { StartPurchasePaymentUseCase } from './application/use-cases/start-purchase-payment.use-case';
import { GetCreditPurchaseUseCase } from './application/use-cases/get-credit-purchase.use-case';
import { CREDITS_REPOSITORY } from './domain/repositories/credits.repository';
import { CreditsRepositoryImpl } from './infrastructure/repositories/credits.repository.impl';
import {
  PAYMENT_PROVIDER,
  PaymentProvider,
} from './domain/payment-provider.port';
import { SandboxPaymentProvider } from './infrastructure/payment/sandbox-payment.provider';
import { MercadoPagoPaymentProvider } from './infrastructure/payment/mercado-pago-payment.provider';
import { ObservabilityService } from '../../shared/infrastructure/observability/observability.service';
import { AUDIT_TRAIL } from './domain/audit-trail.port';
import { AuditTrailRepositoryImpl } from './infrastructure/repositories/audit-trail.repository.impl';

function selectPaymentProvider(
  config: ConfigService,
  observability: ObservabilityService,
  sandboxPaymentProvider: SandboxPaymentProvider,
): PaymentProvider {
  const mercadoPagoAccessToken = config.get<string>(
    'MERCADO_PAGO_ACCESS_TOKEN',
  );

  if (!mercadoPagoAccessToken) {
    observability.log('credits.payment-provider.selected', {
      paymentProvider: 'sandbox',
    });
    return sandboxPaymentProvider;
  }

  observability.log('credits.payment-provider.selected', {
    paymentProvider: 'mercado-pago',
  });
  return new MercadoPagoPaymentProvider({
    accessToken: mercadoPagoAccessToken,
    webhookSecret: config.get<string>('MERCADO_PAGO_WEBHOOK_SECRET') ?? '',
    publicWebhookBaseUrl: config.get<string>('PUBLIC_WEBHOOK_BASE_URL'),
  });
}

@Module({
  controllers: [CreditsController],
  providers: [
    AccessTokenGuard,
    CreditsService,
    { provide: CREDITS_REPOSITORY, useClass: CreditsRepositoryImpl },
    { provide: AUDIT_TRAIL, useClass: AuditTrailRepositoryImpl },
    SandboxPaymentProvider,
    {
      provide: PAYMENT_PROVIDER,
      inject: [ConfigService, ObservabilityService, SandboxPaymentProvider],
      useFactory: selectPaymentProvider,
    },
    ListCreditPackagesUseCase,
    CreateCreditPurchaseUseCase,
    GetCreditBalanceUseCase,
    StartPurchasePaymentUseCase,
    GetCreditPurchaseUseCase,
  ],
})
export class CreditsModule {}
