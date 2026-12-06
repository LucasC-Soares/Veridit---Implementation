import { Injectable } from '@nestjs/common';
import {
  RecordReportContent,
  RecordReportTemplate,
  ReportedScreenshot,
} from '../../application/record-report.service';

const PLATFORM_TIME_ZONE = 'America/Sao_Paulo';
const UNREGISTERED_VALUE = 'não registrado';
const SECONDS_PER_HOUR = 3600;
const SECONDS_PER_MINUTE = 60;
const MILLISECONDS_PER_SECOND = 1000;
const CPF_PATTERN = /^(\d{3})(\d{3})(\d{3})(\d{2})$/;

const reportDateFormat = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'short',
  timeStyle: 'medium',
  timeZone: PLATFORM_TIME_ZONE,
});

const byteCountFormat = new Intl.NumberFormat('pt-BR');

const HTML_SPECIAL_CHARACTERS: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

const REPORT_STYLE = `
  body { font-family: Arial, Helvetica, sans-serif; color: #1a1a1a; font-size: 11px; margin: 32px; }
  h1 { font-size: 18px; margin-bottom: 4px; }
  h2 { font-size: 13px; margin-top: 24px; }
  table { width: 100%; border-collapse: collapse; }
  th, td { border: 1px solid #c8c8c8; padding: 6px; text-align: left; vertical-align: top; }
  th { background: #f0f0f0; }
  .summary th { width: 30%; }
  .breakable { word-break: break-all; }
  .notice { margin-top: 24px; color: #555555; }
`;

function escapeHtml(text: string): string {
  return text.replace(
    /[&<>"']/g,
    (character) => HTML_SPECIAL_CHARACTERS[character],
  );
}

@Injectable()
export class RecordReportHtmlTemplate implements RecordReportTemplate {
  readonly versionedName = 'record-report.v1';

  render(content: RecordReportContent): string {
    const { record, holder, screenshots } = content;
    const summaryRows: [string, string][] = [
      ['Título', record.title],
      ['Id do relatório', content.reportId],
      ['Usuário', holder.name],
      ['CPF', this.formatCpf(holder.cpf)],
      ['Id do registro', String(record.recordId)],
      ['Data/hora início', this.formatDate(record.startedAt)],
      ['Data/hora fim', this.formatDate(record.finishedAt)],
      ['Duração', this.formatDuration(record.startedAt, record.finishedAt)],
      ['URL do site navegado', record.siteUrl],
      ['Imagens capturadas', String(screenshots.length)],
    ];

    return [
      '<!DOCTYPE html>',
      '<html lang="pt-BR">',
      '<head><meta charset="utf-8">',
      `<title>Relatório do registro ${record.recordId}</title>`,
      `<style>${REPORT_STYLE}</style>`,
      '</head>',
      '<body>',
      '<h1>Relatório do registro de conteúdo</h1>',
      `<p>Gerado pelo Veridit em ${escapeHtml(this.formatDate(content.generatedAt))}.</p>`,
      this.renderSummary(summaryRows),
      '<h2>Imagens capturadas</h2>',
      this.renderScreenshots(screenshots),
      '<p class="notice">O SHA-256 de cada imagem permite verificar que o arquivo não foi alterado depois da captura.</p>',
      `<p class="notice">Modelo do relatório: ${this.versionedName}.</p>`,
      '</body>',
      '</html>',
    ].join('');
  }

  private renderSummary(summaryRows: [string, string][]): string {
    const rows = summaryRows.map(
      ([label, value]) =>
        `<tr><th>${label}</th><td class="breakable">${escapeHtml(value)}</td></tr>`,
    );
    return `<table class="summary">${rows.join('')}</table>`;
  }

  private renderScreenshots(screenshots: ReportedScreenshot[]): string {
    const header =
      '<tr><th>Nome do arquivo</th><th>Tamanho do arquivo</th><th>Site da imagem</th><th>SHA-256</th></tr>';
    const rows = screenshots.map((screenshot) =>
      [
        '<tr>',
        `<td class="breakable">${escapeHtml(screenshot.fileName)}</td>`,
        `<td>${byteCountFormat.format(screenshot.sizeBytes)} bytes</td>`,
        `<td class="breakable">${escapeHtml(screenshot.sourceUrl ?? UNREGISTERED_VALUE)}</td>`,
        `<td class="breakable">${escapeHtml(screenshot.sha256)}</td>`,
        '</tr>',
      ].join(''),
    );
    return `<table>${header}${rows.join('')}</table>`;
  }

  private formatDate(date: Date | null): string {
    if (!date) {
      return UNREGISTERED_VALUE;
    }
    return `${reportDateFormat.format(date)} (horário de Brasília)`;
  }

  private formatDuration(startedAt: Date | null, finishedAt: Date): string {
    if (!startedAt) {
      return UNREGISTERED_VALUE;
    }
    const totalSeconds = Math.floor(
      (finishedAt.getTime() - startedAt.getTime()) / MILLISECONDS_PER_SECOND,
    );
    const hours = Math.floor(totalSeconds / SECONDS_PER_HOUR);
    const minutes = Math.floor(
      (totalSeconds % SECONDS_PER_HOUR) / SECONDS_PER_MINUTE,
    );
    const seconds = totalSeconds % SECONDS_PER_MINUTE;
    return [hours, minutes, seconds]
      .map((timePart) => String(timePart).padStart(2, '0'))
      .join(':');
  }

  private formatCpf(cpf: string): string {
    return cpf.replace(CPF_PATTERN, '$1.$2.$3-$4');
  }
}
