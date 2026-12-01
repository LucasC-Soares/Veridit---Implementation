import { Inject, Injectable, OnModuleDestroy } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Browser, chromium } from 'playwright';
import { ObservabilityService } from '../../../shared/infrastructure/observability/observability.service';
import {
  OBJECT_STORAGE,
  ObjectStorage,
} from '../../../shared/infrastructure/storage/object-storage.port';
import {
  EVIDENCE_ARTIFACTS_REPOSITORY,
  EvidenceArtifactsRepository,
  ListedEvidenceArtifact,
} from '../domain/evidence-artifacts.repository';
import {
  RecordHolder,
  USERS_DIRECTORY,
  UsersDirectory,
} from '../domain/users-directory.port';

export const RECORD_REPORT_TEMPLATE = Symbol('RECORD_REPORT_TEMPLATE');

const ARTIFACT_TYPE = {
  SCREENSHOT: 'SCREENSHOT',
  REPORT: 'REPORT',
} as const;

const REPORT_CONTENT_TYPE = 'application/pdf';
const REPORT_PAGE_FORMAT = 'A4';

export interface CompletedRecord {
  recordId: number;
  userId: number;
  title: string;
  siteUrl: string;
  startedAt: Date | null;
  finishedAt: Date;
}

export interface ReportedScreenshot {
  fileName: string;
  sizeBytes: number;
  sha256: string;
  sourceUrl: string | null;
}

export interface RecordReportContent {
  reportId: string;
  generatedAt: Date;
  record: CompletedRecord;
  holder: RecordHolder;
  screenshots: ReportedScreenshot[];
}

export interface RecordReportTemplate {
  readonly versionedName: string;
  render(content: RecordReportContent): string;
}

@Injectable()
export class RecordReportService implements OnModuleDestroy {
  private browserLaunch?: Promise<Browser>;

  constructor(
    @Inject(EVIDENCE_ARTIFACTS_REPOSITORY)
    private readonly artifacts: EvidenceArtifactsRepository,
    @Inject(USERS_DIRECTORY) private readonly users: UsersDirectory,
    @Inject(RECORD_REPORT_TEMPLATE)
    private readonly template: RecordReportTemplate,
    @Inject(OBJECT_STORAGE) private readonly storage: ObjectStorage,
    private readonly observability: ObservabilityService,
  ) {}

  async generate(
    record: CompletedRecord,
    correlationId: string,
  ): Promise<void> {
    const recordArtifacts = await this.artifacts.listByRecord(record.recordId);
    if (this.hasReport(recordArtifacts)) {
      this.observability.log('Relatório do registro já gerado.', {
        recordId: record.recordId,
        correlationId,
      });
      return;
    }

    const reportId = randomUUID();
    const html = this.template.render({
      reportId,
      generatedAt: new Date(),
      record,
      holder: await this.users.findHolder(record.userId),
      screenshots: this.screenshotsOf(recordArtifacts),
    });
    const pdf = await this.convertToPdf(html);

    const objectKey = `records/${record.recordId}/reports/${reportId}.pdf`;
    const storedObject = await this.storage.put(objectKey, pdf);
    await this.artifacts.register({
      recordId: record.recordId,
      objectKey,
      artifactType: ARTIFACT_TYPE.REPORT,
      sha256: storedObject.sha256,
      sizeBytes: storedObject.sizeBytes,
      sourceUrl: null,
      contentType: REPORT_CONTENT_TYPE,
      fileName: `relatorio-${reportId}.pdf`,
    });
    await this.storage.applyRetention(objectKey);

    this.observability.log('Relatório do registro gerado.', {
      recordId: record.recordId,
      reportId,
      template: this.template.versionedName,
      correlationId,
    });
  }

  async onModuleDestroy(): Promise<void> {
    if (this.browserLaunch) {
      const browser = await this.browserLaunch;
      await browser.close();
    }
  }

  private hasReport(recordArtifacts: ListedEvidenceArtifact[]): boolean {
    return recordArtifacts.some(
      (artifact) => artifact.artifactType === ARTIFACT_TYPE.REPORT,
    );
  }

  private screenshotsOf(
    recordArtifacts: ListedEvidenceArtifact[],
  ): ReportedScreenshot[] {
    return recordArtifacts
      .filter((artifact) => artifact.artifactType === ARTIFACT_TYPE.SCREENSHOT)
      .map((screenshot) => ({
        fileName: screenshot.fileName,
        sizeBytes: screenshot.sizeBytes,
        sha256: screenshot.sha256,
        sourceUrl: screenshot.sourceUrl,
      }));
  }

  private async convertToPdf(html: string): Promise<Buffer> {
    this.browserLaunch ??= chromium.launch();
    const browser = await this.browserLaunch;
    const context = await browser.newContext({ javaScriptEnabled: false });
    try {
      const page = await context.newPage();
      await page.setContent(html, { waitUntil: 'load' });
      return await page.pdf({
        format: REPORT_PAGE_FORMAT,
        printBackground: true,
      });
    } finally {
      await context.close();
    }
  }
}
