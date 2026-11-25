import { Injectable } from '@nestjs/common';
import amqp, { ChannelModel, ConfirmChannel } from 'amqplib';
import {
  MessageBroker,
  MessageEnvelope,
  MessageSubscription,
} from './message-broker.port';

const EVENTS_EXCHANGE = 'veridit.events';

@Injectable()
export class RabbitMqMessageBroker implements MessageBroker {
  private connection?: ChannelModel;
  private channel?: ConfirmChannel;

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
    await channel.consume(queue.queue, (raw) => {
      if (!raw) return;
      void handler(
        JSON.parse(raw.content.toString()) as MessageEnvelope<TPayload>,
      )
        .then(() => {
          channel.ack(raw);
        })
        .catch(() => {
          channel.nack(raw, false, false);
        });
    });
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
