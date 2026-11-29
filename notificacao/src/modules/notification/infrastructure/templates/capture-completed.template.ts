import { MailMessage } from '../../domain/mailer.port';
import { EMAIL_TOPIC, EmailTemplate } from '../../domain/email-template.port';

export interface CapturedScreenshot {
  fileName: string;
  sourceUrl: string;
  sha256: string;
}

export interface CaptureCompletedPayload {
  email: string;
  fullName: string | null;
  recordId: number;
  title: string;
  siteUrl: string;
  startedAt: string | null;
  finishedAt: string;
  screenshots: CapturedScreenshot[];
}

const PLATFORM_TIME_ZONE = 'America/Sao_Paulo';

const UNREGISTERED_TIME = 'não registrado';

const captureDateFormat = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'short',
  timeStyle: 'medium',
  timeZone: PLATFORM_TIME_ZONE,
});

const HTML_SPECIAL_CHARACTERS: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export function escapeHtml(text: string): string {
  return text.replace(
    /[&<>"']/g,
    (character) => HTML_SPECIAL_CHARACTERS[character],
  );
}

export function greetingFor(fullName: string | null): string {
  if (!fullName) {
    return 'Olá,';
  }
  return `Olá, ${fullName},`;
}

export class CaptureCompletedTemplate implements EmailTemplate {
  readonly topic = EMAIL_TOPIC.CAPTURE_COMPLETED;
  readonly versionedName = 'capture-completed.v1';

  constructor(private readonly platformUrl: string) {}

  render(payload: unknown): MailMessage {
    const capture = payload as CaptureCompletedPayload;
    const recordUrl = `${this.platformUrl}/records/${capture.recordId}`;
    const greeting = greetingFor(capture.fullName);
    const intro = 'A captura de tela do seu registro foi concluída.';
    const captureSummary = [
      `Título: ${capture.title}`,
      `URL: ${capture.siteUrl}`,
      `Início: ${this.formatCaptureTime(capture.startedAt)} (horário de Brasília)`,
      `Fim: ${this.formatCaptureTime(capture.finishedAt)} (horário de Brasília)`,
    ];
    const hashNotice =
      'Guarde este email: o SHA-256 de cada tela permite verificar que o arquivo não foi alterado depois da captura.';
    const screenshotLines = capture.screenshots.map(
      (screenshot) => `${screenshot.fileName} · SHA-256: ${screenshot.sha256}`,
    );

    return {
      to: capture.email,
      subject: `Captura de tela concluída no Veridit: ${capture.title}`,
      text: [
        greeting,
        '',
        intro,
        '',
        ...captureSummary,
        '',
        'Telas capturadas:',
        ...screenshotLines.map((line) => `- ${line}`),
        '',
        hashNotice,
        '',
        `Detalhes do registro: ${recordUrl}`,
      ].join('\n'),
      html: [
        `<p>${escapeHtml(greeting)}</p>`,
        `<p>${intro}</p>`,
        this.toHtmlList(captureSummary),
        '<p>Telas capturadas:</p>',
        this.toHtmlList(screenshotLines),
        `<p>${hashNotice}</p>`,
        `<p><a href="${escapeHtml(recordUrl)}">Detalhes do registro</a></p>`,
      ].join(''),
    };
  }

  private formatCaptureTime(isoTime: string | null): string {
    if (!isoTime) {
      return UNREGISTERED_TIME;
    }
    return captureDateFormat.format(new Date(isoTime));
  }

  private toHtmlList(lines: string[]): string {
    const items = lines.map((line) => `<li>${escapeHtml(line)}</li>`);
    return `<ul>${items.join('')}</ul>`;
  }
}
