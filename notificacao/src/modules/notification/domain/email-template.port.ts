import { MailMessage } from './mailer.port';

export const EMAIL_TEMPLATES = Symbol('EMAIL_TEMPLATES');

export const EMAIL_TOPIC = {
  PAYMENT_CONFIRMED: 'email.payment-confirmed',
  CAPTURE_COMPLETED: 'email.capture-completed',
  CAPTURE_FAILED: 'email.capture-failed',
} as const;

export interface EmailTemplate {
  readonly topic: string;
  readonly versionedName: string;
  render(payload: unknown): MailMessage;
}
