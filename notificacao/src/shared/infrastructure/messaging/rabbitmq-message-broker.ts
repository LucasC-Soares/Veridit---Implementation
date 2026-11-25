import { Injectable } from '@nestjs/common';
import amqp, { ChannelModel, ConfirmChannel, ConsumeMessage } from 'amqplib';
import {
  MessageBroker,
  MessageEnvelope,
  MessageRetryPolicy,
  MessageSubscription,
} from './message-broker.port';
import { ObservabilityService } from '../observability/observability.service';

const EVENTS_EXCHANGE = 'veridit.events';
const DEFAULT_EXCHANGE = '';
const RETRY_LEVEL_HEADER = 'x-retry-level';
const FIRST_DELIVERY_RETRY_LEVEL = 0;

@Injectable()
export class RabbitMqMessageBroker implements MessageBroker {
  private connection?: ChannelModel;
  private channel?: ConfirmChannel;

  constructor(private readonly observability: ObservabilityService) {}

  async publish<TPayload>(message: MessageEnvelope<TPayload>): Promise<void> {
    const channel = await this.getChannel();
    channel.publish(
      EVENTS_EXCHANGE,
      message.topic,
      Buffer.from(JSON.stringify(message)),
      {
        persistent: true,
        messageId: message.id,
        correlationId: message.correlationId,
      },
    );
    await channel.waitForConfirms();
  }

  async subscribe<TPayload>(
    subscription: MessageSubscription,
    handler: (message: MessageEnvelope<TPayload>) => Promise<void>,
  ): Promise<void> {
    const channel = await this.getChannel();
    const queue = await channel.assertQueue(subscription.queue, {
      durable: true,
      deadLetterExchange: 'veridit.dlx',
    });
    await channel.bindQueue(
      queue.queue,
      EVENTS_EXCHANGE,
      subscription.topicPattern,
    );
    const retryPolicy = subscription.retryPolicy;
    if (retryPolicy) {
      await this.declareRetryQueues(channel, queue.queue, retryPolicy);
    }
    await channel.consume(queue.queue, (raw) => {
      if (!raw) return;
      const message = JSON.parse(
        raw.content.toString(),
      ) as MessageEnvelope<TPayload>;
      void handler(message)
        .then(() => {
          channel.ack(raw);
        })
        .catch(async (error: unknown) => {
          if (!retryPolicy) {
            channel.nack(raw, false, false);
            return;
          }
          await this.forwardFailedDelivery(
            channel,
            raw,
            message,
            retryPolicy,
            error,
          );
          channel.ack(raw);
        })
        .catch((error: unknown) => {
          this.observability.error('messaging.failed-delivery-not-forwarded', {
            messageId: message.id,
            topic: message.topic,
            correlationId: message.correlationId,
            reason: describeError(error),
          });
        });
    });
  }

  private async declareRetryQueues(
    channel: ConfirmChannel,
    workQueue: string,
    retryPolicy: MessageRetryPolicy,
  ): Promise<void> {
    for (const waitQueue of retryPolicy.waitQueues) {
      await channel.assertQueue(waitQueue.queue, {
        durable: true,
        messageTtl: waitQueue.delayMs,
        deadLetterExchange: DEFAULT_EXCHANGE,
        deadLetterRoutingKey: workQueue,
      });
    }
    await channel.assertQueue(retryPolicy.deadLetterQueue, { durable: true });
  }

  private async forwardFailedDelivery(
    channel: ConfirmChannel,
    raw: ConsumeMessage,
    message: MessageEnvelope,
    retryPolicy: MessageRetryPolicy,
    error: unknown,
  ): Promise<void> {
    const retryLevel = this.retryLevelOf(raw);
    const nextWaitQueue = retryPolicy.waitQueues.at(retryLevel);
    const logContext = {
      messageId: message.id,
      topic: message.topic,
      correlationId: message.correlationId,
      reason: describeError(error),
    };

    if (!nextWaitQueue) {
      await this.sendToQueue(
        channel,
        retryPolicy.deadLetterQueue,
        raw,
        retryLevel,
      );
      this.observability.error('messaging.message-dead-lettered', {
        ...logContext,
        retryLevel,
        queue: retryPolicy.deadLetterQueue,
      });
      return;
    }

    const nextRetryLevel = retryLevel + 1;
    await this.sendToQueue(channel, nextWaitQueue.queue, raw, nextRetryLevel);
    this.observability.log('messaging.retry-scheduled', {
      ...logContext,
      retryLevel: nextRetryLevel,
      queue: nextWaitQueue.queue,
      delayMs: nextWaitQueue.delayMs,
    });
  }

  private retryLevelOf(raw: ConsumeMessage): number {
    const retryLevelHeader: unknown =
      raw.properties.headers?.[RETRY_LEVEL_HEADER];
    if (typeof retryLevelHeader !== 'number') return FIRST_DELIVERY_RETRY_LEVEL;
    return retryLevelHeader;
  }

  private async sendToQueue(
    channel: ConfirmChannel,
    queue: string,
    raw: ConsumeMessage,
    retryLevel: number,
  ): Promise<void> {
    channel.sendToQueue(queue, raw.content, {
      persistent: true,
      messageId: raw.properties.messageId as string | undefined,
      correlationId: raw.properties.correlationId as string | undefined,
      headers: { [RETRY_LEVEL_HEADER]: retryLevel },
    });
    await channel.waitForConfirms();
  }

  private async getChannel(): Promise<ConfirmChannel> {
    if (this.channel) return this.channel;
    const url = process.env.RABBITMQ_URL;
    if (!url) throw new Error('RABBITMQ_URL não configurada.');
    const connection = await amqp.connect(url);
    connection.on('error', () => {
      this.forgetClosedConnection();
    });
    connection.on('close', () => {
      this.forgetClosedConnection();
    });
    this.connection = connection;
    const channel = await connection.createConfirmChannel();
    await channel.assertExchange(EVENTS_EXCHANGE, 'topic', { durable: true });
    this.channel = channel;
    return this.channel;
  }

  private forgetClosedConnection(): void {
    this.connection = undefined;
    this.channel = undefined;
  }
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
