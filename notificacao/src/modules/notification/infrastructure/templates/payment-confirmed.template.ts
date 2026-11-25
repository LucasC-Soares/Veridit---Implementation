import { MailMessage } from '../../domain/mailer.port';
import { EMAIL_TOPIC, EmailTemplate } from '../../domain/email-template.port';

export interface PaymentConfirmedPayload {
  email: string;
  packageName: string;
  credits: number;
  totalCents: number;
  paidAt: string;
}

const PLATFORM_TIME_ZONE = 'America/Sao_Paulo';

const currencyFormat = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

const paymentDateFormat = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: PLATFORM_TIME_ZONE,
});

export class PaymentConfirmedTemplate implements EmailTemplate {
  readonly topic = EMAIL_TOPIC.PAYMENT_CONFIRMED;
  readonly versionedName = 'payment-confirmed.v1';

  constructor(private readonly platformUrl: string) {}

  render(payload: unknown): MailMessage {
    const purchase = payload as PaymentConfirmedPayload;
    const totalAmount = currencyFormat.format(purchase.totalCents / 100);
    const paymentDate = paymentDateFormat.format(new Date(purchase.paidAt));
    const creditsUrl = `${this.platformUrl}/credits`;
    const purchaseSummary = [
      `Pacote: ${purchase.packageName}`,
      `Créditos: ${purchase.credits}`,
      `Valor total: ${totalAmount}`,
      `Data do pagamento: ${paymentDate} (horário de Brasília)`,
    ];

    return {
      to: purchase.email,
      subject: 'Compra de créditos confirmada no Veridit',
      text: [
        'Seu pagamento foi confirmado e os créditos já estão disponíveis.',
        '',
        ...purchaseSummary,
        '',
        `Acesse a plataforma: ${creditsUrl}`,
      ].join('\n'),
      html: [
        '<p>Seu pagamento foi confirmado e os créditos já estão disponíveis.</p>',
        `<ul>${purchaseSummary.map((line) => `<li>${line}</li>`).join('')}</ul>`,
        `<p><a href="${creditsUrl}">Acesse a plataforma</a></p>`,
      ].join(''),
    };
  }
}
