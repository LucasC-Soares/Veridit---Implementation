export const MESSAGE_BROKER = Symbol('MESSAGE_BROKER');

export interface MessageEnvelope<TPayload = unknown> {
  id: string;
  topic: string;
  correlationId: string;
  payload: TPayload;
}

export interface RetryWaitQueue {
  queue: string;
  delayMs: number;
}

export interface MessageRetryPolicy {
  waitQueues: RetryWaitQueue[];
  deadLetterQueue: string;
}

export interface MessageSubscription {
  queue: string;
  topicPattern: string;
  retryPolicy?: MessageRetryPolicy;
}

export interface MessageBroker {
  publish<TPayload>(message: MessageEnvelope<TPayload>): Promise<void>;
  subscribe<TPayload>(
    subscription: MessageSubscription,
    handler: (message: MessageEnvelope<TPayload>) => Promise<void>,
  ): Promise<void>;
}
