import { Global, Module } from '@nestjs/common';
import { MAILER } from './domain/mailer.port';
import { LogMailer } from './infrastructure/log-mailer';
import { OUTBOX_REPOSITORY } from './domain/outbox.repository';
import { OutboxRepositoryImpl } from './infrastructure/outbox.repository.impl';
import { OutboxRelay } from './application/outbox-relay.service';

@Global()
@Module({
  providers: [
    { provide: MAILER, useClass: LogMailer },
    { provide: OUTBOX_REPOSITORY, useClass: OutboxRepositoryImpl },
    OutboxRelay,
  ],
  exports: [MAILER],
})
export class NotificationModule {}
