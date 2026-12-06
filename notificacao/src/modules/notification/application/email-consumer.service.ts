import { Inject, Injectable, OnApplicationBootstrap } from '@nestjs/common';
import {
  MESSAGE_BROKER,
  MessageBroker,
  MessageEnvelope,
  MessageRetryPolicy,
} from '../../../shared/infrastructure/messaging/message-broker.port';
import { ObservabilityService } from '../../../shared/infrastructure/observability/observability.service';
import {
  EMAIL_DELIVERIES_REPOSITORY,
  EmailDeliveriesRepository,
} from '../domain/email-deliveries.repository';
import { EMAIL_TEMPLATES, EmailTemplate } from '../domain/email-template.port';
import { MAILER, Mailer } from '../domain/mailer.port';

export const EMAIL_QUEUE = 'notification.email';
export const EMAIL_TOPIC_PATTERN = 'email.*';
export const EMAIL_RETRY_POLICY = Symbol('EMAIL_RETRY_POLICY');

@Injectable()
export class EmailConsumer implements OnApplicationBootstrap {
  constructor(
    @Inject(MESSAGE_BROKER) private readonly broker: MessageBroker,
    @Inject(MAILER) private readonly mailer: Mailer,
    @Inject(EMAIL_DELIVERIES_REPOSITORY)
    private readonly deliveries: EmailDeliveriesRepository,
    @Inject(EMAIL_TEMPLATES) private readonly templates: EmailTemplate[],
    @Inject(EMAIL_RETRY_POLICY)
    private readonly retryPolicy: MessageRetryPolicy,
    private readonly observability: ObservabilityService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.broker.subscribe(
      {
        queue: EMAIL_QUEUE,
        topicPattern: EMAIL_TOPIC_PATTERN,
        retryPolicy: this.retryPolicy,
      },
      (message) => this.deliver(message),
    );
  }

  async deliver(message: MessageEnvelope): Promise<void> {
    const template = this.templates.find(
      (candidate) => candidate.topic === message.topic,
    );
    if (!template) {
      this.observability.error('notification.email.template-missing', {
        messageId: message.id,
        topic: message.topic,
        correlationId: message.correlationId,
      });
      return;
    }

    const email = template.render(message.payload);
    const delivery = { messageId: message.id, recipient: email.to };
    await this.deliveries.registerPendingDelivery({
      ...delivery,
      template: template.versionedName,
    });
    if (await this.deliveries.wasSent(delivery)) {
      this.observability.log('notification.email.already-sent', {
        messageId: message.id,
        template: template.versionedName,
        correlationId: message.correlationId,
      });
      return;
    }

    await this.mailer.send(email);
    await this.deliveries.markAsSent(delivery, new Date());
    this.observability.log('notification.email.sent', {
      messageId: message.id,
      template: template.versionedName,
      correlationId: message.correlationId,
    });
  }
}
