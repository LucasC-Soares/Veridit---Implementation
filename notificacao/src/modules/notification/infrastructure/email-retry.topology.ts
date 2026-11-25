import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  MessageRetryPolicy,
  RetryWaitQueue,
} from '../../../shared/infrastructure/messaging/message-broker.port';

const ONE_MINUTE_MS = 60_000;

const RETRY_AFTER_1_MINUTE: RetryWaitQueue = {
  queue: 'notification.email.retry.1m',
  delayMs: ONE_MINUTE_MS,
};
const RETRY_AFTER_5_MINUTES: RetryWaitQueue = {
  queue: 'notification.email.retry.5m',
  delayMs: 5 * ONE_MINUTE_MS,
};
const RETRY_AFTER_30_MINUTES: RetryWaitQueue = {
  queue: 'notification.email.retry.30m',
  delayMs: 30 * ONE_MINUTE_MS,
};
const RETRY_AFTER_2_HOURS: RetryWaitQueue = {
  queue: 'notification.email.retry.2h',
  delayMs: 120 * ONE_MINUTE_MS,
};

const EMAIL_RETRY_LEVELS: RetryWaitQueue[] = [
  RETRY_AFTER_1_MINUTE,
  RETRY_AFTER_5_MINUTES,
  RETRY_AFTER_30_MINUTES,
  RETRY_AFTER_2_HOURS,
];

const EMAIL_DEAD_LETTER_QUEUE = 'notification.email.dead';

@Injectable()
export class EmailRetryTopology implements MessageRetryPolicy {
  readonly waitQueues: RetryWaitQueue[];
  readonly deadLetterQueue = EMAIL_DEAD_LETTER_QUEUE;

  constructor(config: ConfigService) {
    const delayOverrideMs = config.get<string>('EMAIL_RETRY_DELAY_OVERRIDE_MS');
    this.waitQueues = delayOverrideMs
      ? EMAIL_RETRY_LEVELS.map((level) => ({
          ...level,
          delayMs: Number(delayOverrideMs),
        }))
      : EMAIL_RETRY_LEVELS;
  }
}
