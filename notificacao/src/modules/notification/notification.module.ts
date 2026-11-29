import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MAILER } from './domain/mailer.port';
import { SmtpMailer } from './infrastructure/smtp-mailer';
import { OUTBOX_REPOSITORY } from './domain/outbox.repository';
import { OutboxRepositoryImpl } from './infrastructure/outbox.repository.impl';
import { OutboxRelay } from './application/outbox-relay.service';
import { EMAIL_DELIVERIES_REPOSITORY } from './domain/email-deliveries.repository';
import { EmailDeliveriesRepositoryImpl } from './infrastructure/email-deliveries.repository.impl';
import { EMAIL_TEMPLATES } from './domain/email-template.port';
import { PaymentConfirmedTemplate } from './infrastructure/templates/payment-confirmed.template';
import { CaptureCompletedTemplate } from './infrastructure/templates/capture-completed.template';
import { CaptureFailedTemplate } from './infrastructure/templates/capture-failed.template';
import {
  EMAIL_RETRY_POLICY,
  EmailConsumer,
} from './application/email-consumer.service';
import { EmailRetryTopology } from './infrastructure/email-retry.topology';

@Global()
@Module({
  providers: [
    { provide: MAILER, useClass: SmtpMailer },
    { provide: OUTBOX_REPOSITORY, useClass: OutboxRepositoryImpl },
    OutboxRelay,
    {
      provide: EMAIL_DELIVERIES_REPOSITORY,
      useClass: EmailDeliveriesRepositoryImpl,
    },
    {
      provide: EMAIL_TEMPLATES,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const platformUrl = config.getOrThrow<string>('FRONTEND_URL');
        return [
          new PaymentConfirmedTemplate(platformUrl),
          new CaptureCompletedTemplate(platformUrl),
          new CaptureFailedTemplate(platformUrl),
        ];
      },
    },
    { provide: EMAIL_RETRY_POLICY, useClass: EmailRetryTopology },
    EmailConsumer,
  ],
  exports: [MAILER],
})
export class NotificationModule {}
