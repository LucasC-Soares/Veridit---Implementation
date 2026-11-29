import { MailMessage } from '../../domain/mailer.port';
import { EMAIL_TOPIC, EmailTemplate } from '../../domain/email-template.port';
import { escapeHtml, greetingFor } from './capture-completed.template';

export interface CaptureFailedPayload {
  email: string;
  fullName: string | null;
  recordId: number;
  title: string;
  siteUrl: string;
  failureReason: string;
}

export class CaptureFailedTemplate implements EmailTemplate {
  readonly topic = EMAIL_TOPIC.CAPTURE_FAILED;
  readonly versionedName = 'capture-failed.v1';

  constructor(private readonly platformUrl: string) {}

  render(payload: unknown): MailMessage {
    const failure = payload as CaptureFailedPayload;
    const newCaptureUrl = `${this.platformUrl}/capture`;
    const greeting = greetingFor(failure.fullName);
    const intro =
      'Não foi possível concluir a captura de tela do seu registro.';
    const failureSummary = [
      `Título: ${failure.title}`,
      `URL: ${failure.siteUrl}`,
      `Motivo: ${failure.failureReason}`,
    ];
    const refundNotice =
      'O crédito debitado ao iniciar o registro foi devolvido ao seu saldo.';
    const newCaptureInvitation =
      'Se o conteúdo ainda estiver disponível, inicie uma nova captura.';
    const failureSummaryItems = failureSummary.map(
      (line) => `<li>${escapeHtml(line)}</li>`,
    );

    return {
      to: failure.email,
      subject: `Falha na captura de tela no Veridit: ${failure.title}`,
      text: [
        greeting,
        '',
        intro,
        '',
        ...failureSummary,
        '',
        refundNotice,
        newCaptureInvitation,
        '',
        `Iniciar nova captura: ${newCaptureUrl}`,
      ].join('\n'),
      html: [
        `<p>${escapeHtml(greeting)}</p>`,
        `<p>${intro}</p>`,
        `<ul>${failureSummaryItems.join('')}</ul>`,
        `<p>${refundNotice}</p>`,
        `<p>${newCaptureInvitation}</p>`,
        `<p><a href="${escapeHtml(newCaptureUrl)}">Iniciar nova captura</a></p>`,
      ].join(''),
    };
  }
}
