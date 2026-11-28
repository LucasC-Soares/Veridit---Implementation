import {
  BadGatewayException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  OnModuleDestroy,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { Browser, BrowserContext, chromium, Page, Route } from 'playwright';
import {
  MESSAGE_BROKER,
  MessageBroker,
} from '../../../shared/infrastructure/messaging/message-broker.port';
import { ObservabilityService } from '../../../shared/infrastructure/observability/observability.service';
import { EGRESS_POLICY, EgressPolicy } from '../domain/egress-policy.port';
import { EGRESS_PROXY, EgressProxy } from '../domain/egress-proxy.port';

export const SESSION_CLOSED_TOPIC = 'media.session-closed';

export const SESSION_CLOSE_REASON = {
  MAX_DURATION: 'MAX_DURATION',
  INACTIVITY: 'INACTIVITY',
} as const;

export type SessionCloseReason =
  (typeof SESSION_CLOSE_REASON)[keyof typeof SESSION_CLOSE_REASON];

export interface SessionClosedPayload {
  recordId: number;
  reason: SessionCloseReason;
  closedAt: string;
}

export interface CaptureViewport {
  width: number;
  height: number;
}

export interface CaptureSessionMetadata {
  browserVersion: string;
  userAgent: string;
  viewport: CaptureViewport;
}

export interface PageScreenshot {
  png: Buffer;
  pageUrl: string;
}

export const CAPTURE_INPUT_KIND = {
  CLICK: 'click',
  SCROLL: 'scroll',
  TYPE: 'type',
  KEY: 'key',
  BACK: 'back',
} as const;

export const ALLOWED_INPUT_KEYS = [
  'Enter',
  'Tab',
  'Backspace',
  'Delete',
  'Escape',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
] as const;

export type CaptureInput =
  | { kind: typeof CAPTURE_INPUT_KIND.CLICK; x: number; y: number }
  | { kind: typeof CAPTURE_INPUT_KIND.SCROLL; deltaX: number; deltaY: number }
  | { kind: typeof CAPTURE_INPUT_KIND.TYPE; text: string }
  | { kind: typeof CAPTURE_INPUT_KIND.KEY; key: string }
  | { kind: typeof CAPTURE_INPUT_KIND.BACK };

interface CaptureSession {
  context: BrowserContext;
  page: Page;
  durationTimer: NodeJS.Timeout;
  idleTimer: NodeJS.Timeout;
}

const CAPTURE_VIEWPORT: CaptureViewport = { width: 1366, height: 768 };
const MAX_SESSION_DURATION_MINUTES = 30;
const DEFAULT_IDLE_TIMEOUT_MINUTES = 5;
const DEFAULT_MAX_CAPTURE_SESSIONS = 5;
const NAVIGATION_TIMEOUT_MS = 30_000;
const MILLISECONDS_PER_MINUTE = 60_000;

@Injectable()
export class CaptureSessionManager implements OnModuleDestroy {
  private readonly sessions = new Map<number, CaptureSession>();
  private readonly openingRecordIds = new Set<number>();
  private readonly maxCaptureSessions: number;
  private readonly idleTimeoutMs: number;
  private browserLaunch?: Promise<Browser>;

  constructor(
    @Inject(EGRESS_POLICY) private readonly egress: EgressPolicy,
    @Inject(EGRESS_PROXY) private readonly egressProxy: EgressProxy,
    @Inject(MESSAGE_BROKER) private readonly broker: MessageBroker,
    private readonly observability: ObservabilityService,
    config: ConfigService,
  ) {
    this.maxCaptureSessions = Number(
      config.get<string>('MAX_CAPTURE_SESSIONS') ??
        DEFAULT_MAX_CAPTURE_SESSIONS,
    );
    const idleTimeoutMinutes = Number(
      config.get<string>('CAPTURE_SESSION_IDLE_MINUTES') ??
        DEFAULT_IDLE_TIMEOUT_MINUTES,
    );
    this.idleTimeoutMs = idleTimeoutMinutes * MILLISECONDS_PER_MINUTE;
  }

  async open(
    recordId: number,
    siteUrl: string,
  ): Promise<CaptureSessionMetadata> {
    this.reserveSlot(recordId);
    try {
      await this.egress.validate(siteUrl);
      return await this.startSession(recordId, siteUrl);
    } finally {
      this.openingRecordIds.delete(recordId);
    }
  }

  async preview(recordId: number): Promise<Buffer> {
    const session = this.findSession(recordId);
    this.restartIdleTimer(recordId, session);
    return session.page.screenshot({ type: 'jpeg' });
  }

  async screenshot(recordId: number): Promise<PageScreenshot> {
    const session = this.findSession(recordId);
    this.restartIdleTimer(recordId, session);
    const pageUrl = session.page.url();
    const png = await session.page.screenshot({ type: 'png', fullPage: true });
    return { png, pageUrl };
  }

  async applyInput(recordId: number, input: CaptureInput): Promise<void> {
    const session = this.findSession(recordId);
    this.restartIdleTimer(recordId, session);
    const { mouse, keyboard } = session.page;
    switch (input.kind) {
      case CAPTURE_INPUT_KIND.CLICK:
        await mouse.click(input.x, input.y);
        return;
      case CAPTURE_INPUT_KIND.SCROLL:
        await mouse.wheel(input.deltaX, input.deltaY);
        return;
      case CAPTURE_INPUT_KIND.TYPE:
        await keyboard.type(input.text);
        return;
      case CAPTURE_INPUT_KIND.KEY:
        await keyboard.press(input.key);
        return;
      case CAPTURE_INPUT_KIND.BACK:
        await this.goBack(session.page);
        return;
    }
  }

  async close(recordId: number): Promise<void> {
    this.findSession(recordId);
    await this.dispose(recordId);
  }

  async onModuleDestroy(): Promise<void> {
    const openRecordIds = [...this.sessions.keys()];
    await Promise.all(openRecordIds.map((recordId) => this.dispose(recordId)));
    if (this.browserLaunch) {
      const browser = await this.browserLaunch;
      await browser.close();
    }
  }

  private reserveSlot(recordId: number): void {
    const hasSession =
      this.sessions.has(recordId) || this.openingRecordIds.has(recordId);
    if (hasSession) {
      throw new ConflictException(
        'Já existe uma sessão de captura para este registro.',
      );
    }
    const activeSessions = this.sessions.size + this.openingRecordIds.size;
    if (activeSessions >= this.maxCaptureSessions) {
      throw new ServiceUnavailableException('Capacidade de captura esgotada.');
    }
    this.openingRecordIds.add(recordId);
  }

  private async startSession(
    recordId: number,
    siteUrl: string,
  ): Promise<CaptureSessionMetadata> {
    const browser = await this.getBrowser();
    const context = await browser.newContext({
      viewport: CAPTURE_VIEWPORT,
      acceptDownloads: false,
      permissions: [],
      serviceWorkers: 'block',
    });
    const page = await context.newPage();
    await page.route('**/*', (route) => this.applyEgressPolicy(route));
    await this.navigate(context, page, siteUrl);

    this.sessions.set(recordId, {
      context,
      page,
      durationTimer: this.scheduleClose(
        recordId,
        SESSION_CLOSE_REASON.MAX_DURATION,
        MAX_SESSION_DURATION_MINUTES * MILLISECONDS_PER_MINUTE,
      ),
      idleTimer: this.scheduleClose(
        recordId,
        SESSION_CLOSE_REASON.INACTIVITY,
        this.idleTimeoutMs,
      ),
    });
    this.observability.log('Sessão de captura aberta.', { recordId });

    return {
      browserVersion: browser.version(),
      userAgent: await page.evaluate(() => navigator.userAgent),
      viewport: CAPTURE_VIEWPORT,
    };
  }

  private getBrowser(): Promise<Browser> {
    this.browserLaunch ??= this.launchBrowserBehindEgressProxy();
    return this.browserLaunch;
  }

  private async launchBrowserBehindEgressProxy(): Promise<Browser> {
    const proxyServer = await this.egressProxy.serverUrl();
    return chromium.launch({ proxy: { server: proxyServer } });
  }

  private async navigate(
    context: BrowserContext,
    page: Page,
    siteUrl: string,
  ): Promise<void> {
    try {
      await page.goto(siteUrl, {
        waitUntil: 'load',
        timeout: NAVIGATION_TIMEOUT_MS,
      });
    } catch {
      await context.close();
      throw new BadGatewayException('Não foi possível abrir o site informado.');
    }
  }

  private async goBack(page: Page): Promise<void> {
    await page.goBack({
      waitUntil: 'load',
      timeout: NAVIGATION_TIMEOUT_MS,
    });
  }

  private async applyEgressPolicy(route: Route): Promise<void> {
    const isAllowed = await this.isAllowedByEgressPolicy(route.request().url());
    if (isAllowed) {
      await route.continue();
      return;
    }
    await route.abort('blockedbyclient');
  }

  private async isAllowedByEgressPolicy(url: string): Promise<boolean> {
    try {
      await this.egress.validate(url);
      return true;
    } catch {
      return false;
    }
  }

  private findSession(recordId: number): CaptureSession {
    const session = this.sessions.get(recordId);
    if (!session) {
      throw new NotFoundException('Sessão de captura não encontrada.');
    }
    return session;
  }

  private restartIdleTimer(recordId: number, session: CaptureSession): void {
    clearTimeout(session.idleTimer);
    session.idleTimer = this.scheduleClose(
      recordId,
      SESSION_CLOSE_REASON.INACTIVITY,
      this.idleTimeoutMs,
    );
  }

  private scheduleClose(
    recordId: number,
    reason: SessionCloseReason,
    delayMs: number,
  ): NodeJS.Timeout {
    return setTimeout(() => {
      void this.closeOnLimit(recordId, reason);
    }, delayMs);
  }

  private async closeOnLimit(
    recordId: number,
    reason: SessionCloseReason,
  ): Promise<void> {
    if (!this.sessions.has(recordId)) {
      return;
    }
    const correlationId = this.observability.correlationId();
    try {
      await this.dispose(recordId);
      await this.publishSessionClosed(recordId, reason, correlationId);
      this.observability.log('Sessão de captura encerrada por limite.', {
        recordId,
        reason,
        correlationId,
      });
    } catch (error) {
      this.observability.error('Falha ao encerrar a sessão de captura.', {
        recordId,
        reason,
        correlationId,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  private async publishSessionClosed(
    recordId: number,
    reason: SessionCloseReason,
    correlationId: string,
  ): Promise<void> {
    await this.broker.publish<SessionClosedPayload>({
      id: randomUUID(),
      topic: SESSION_CLOSED_TOPIC,
      correlationId,
      payload: { recordId, reason, closedAt: new Date().toISOString() },
    });
  }

  private async dispose(recordId: number): Promise<void> {
    const session = this.sessions.get(recordId);
    if (!session) {
      return;
    }
    this.sessions.delete(recordId);
    clearTimeout(session.durationTimer);
    clearTimeout(session.idleTimer);
    await session.context.close();
  }
}
