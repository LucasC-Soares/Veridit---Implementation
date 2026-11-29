'use client';

import { useCallback, useEffect, useState } from 'react';
import type { FormEvent, KeyboardEvent, MouseEvent, WheelEvent } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ApiError } from '@/lib/api/client';
import { captureService } from '@/services/capture.service';
import { creditsService } from '@/services/credits.service';
import type {
  CaptureInput,
  CaptureRecord,
  CaptureStatus,
  CapturedScreenshot,
} from '@/types/veridit';
import { ScreenView } from './screen-view';

const PREVIEW_REFRESH_INTERVAL_MS = 3_000;
const PREVIEW_WIDTH_PX = 1366;
const PREVIEW_HEIGHT_PX = 768;
const SPECIAL_INPUT_KEYS = new Set([
  'Enter',
  'Tab',
  'Backspace',
  'Delete',
  'Escape',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
]);
const BYTES_PER_KILOBYTE = 1_024;
const SCREENSHOTS_STORAGE_KEY_PREFIX = 'veridit.captureScreenshots.';
const MONOSPACE_FONT = "'IBM Plex Mono', monospace";
const CREDIT_REFUNDED_MESSAGE =
  'O crédito usado neste registro foi devolvido ao seu saldo.';

const HTTP_STATUS = {
  PAYMENT_REQUIRED: 402,
  BAD_GATEWAY: 502,
  SERVICE_UNAVAILABLE: 503,
} as const;

const statusLabels: Record<CaptureStatus, string> = {
  IN_PROGRESS: 'Captura em andamento',
  PROCESSING: 'Em processamento',
  COMPLETED: 'Concluído',
  FAILED: 'Falhou',
};

type StartFailure = {
  message: string;
  isBalanceInsufficient: boolean;
  wasCreditRefunded: boolean;
};

const errorMessage = (cause: unknown, fallback: string) =>
  cause instanceof Error ? cause.message : fallback;

function describeStartFailure(cause: unknown): StartFailure {
  const message = errorMessage(cause, 'Não foi possível iniciar o registro.');
  if (!(cause instanceof ApiError)) {
    return { message, isBalanceInsufficient: false, wasCreditRefunded: false };
  }
  const isCaptureSessionUnavailable =
    cause.status === HTTP_STATUS.BAD_GATEWAY ||
    cause.status === HTTP_STATUS.SERVICE_UNAVAILABLE;
  return {
    message,
    isBalanceInsufficient: cause.status === HTTP_STATUS.PAYMENT_REQUIRED,
    wasCreditRefunded: isCaptureSessionUnavailable,
  };
}

function formatFileSize(sizeBytes: number): string {
  const sizeKilobytes = sizeBytes / BYTES_PER_KILOBYTE;
  return `${sizeKilobytes.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} KB`;
}

function screenshotsStorageKey(recordId: number): string {
  return `${SCREENSHOTS_STORAGE_KEY_PREFIX}${recordId}`;
}

function loadStoredScreenshots(recordId: number): CapturedScreenshot[] {
  const storedScreenshots = sessionStorage.getItem(
    screenshotsStorageKey(recordId),
  );
  if (!storedScreenshots) return [];
  try {
    return JSON.parse(storedScreenshots) as CapturedScreenshot[];
  } catch {
    sessionStorage.removeItem(screenshotsStorageKey(recordId));
    return [];
  }
}

export function NewCapture() {
  const router = useRouter();
  const [siteUrl, setSiteUrl] = useState('');
  const [title, setTitle] = useState('');
  const [balance, setBalance] = useState<number>();
  const [failure, setFailure] = useState<StartFailure>();
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    void creditsService
      .getBalance()
      .then(({ balance: currentBalance }) => setBalance(currentBalance))
      .catch(() => setBalance(undefined));
  }, []);

  async function startCapture(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFailure(undefined);
    setLoading(true);
    try {
      const record = await captureService.start(title, siteUrl);
      router.push(`/capture/${record.id}`);
    } catch (cause: unknown) {
      setFailure(describeStartFailure(cause));
      setLoading(false);
    }
  }

  return (
    <ScreenView
      active="capture"
      eyebrow="O conteúdo pode ser uma tela de um site ou vídeo de navegação."
      title="Novo registro"
    >
      <div className="col" style={{ maxWidth: 600, width: '100%', gap: 24 }}>
        <form
          className="box col"
          style={{ gap: 22 }}
          onSubmit={(event) => void startCapture(event)}
        >
          <div className="fld">
            <label className="lb" htmlFor="url">
              Endereço do site
            </label>
            <input
              className="in"
              id="url"
              type="url"
              placeholder="https://"
              value={siteUrl}
              onChange={(event) => setSiteUrl(event.target.value)}
              required
            />
          </div>
          <div className="fld">
            <label className="lb" htmlFor="title">
              Título do registro do conteúdo
            </label>
            <input
              className="in"
              id="title"
              type="text"
              placeholder="Ex.: Página de produto"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              minLength={3}
              maxLength={180}
              required
            />
          </div>
          <div
            className="row"
            style={{ justifyContent: 'space-between', gap: 12 }}
          >
            <span>
              {balance === undefined
                ? 'Saldo: consultando...'
                : `Saldo: ${balance} créditos`}
            </span>
            <span className="mut">Este registro usa 1 crédito</span>
          </div>
          {failure && (
            <div className="col" role="alert" style={{ gap: 8 }}>
              <p className="error">{failure.message}</p>
              {failure.wasCreditRefunded && (
                <p className="mut">{CREDIT_REFUNDED_MESSAGE}</p>
              )}
              {failure.isBalanceInsufficient && (
                <Link className="lk" href="/credits">
                  Comprar créditos para iniciar o registro
                </Link>
              )}
            </div>
          )}
          <button className="btn pri full" type="submit" disabled={loading}>
            {loading ? 'Abrindo a sessão de captura...' : 'Iniciar registro'}
          </button>
        </form>
        <Link className="lk" href="/credits">
          Comprar créditos
        </Link>
      </div>
    </ScreenView>
  );
}

export function CaptureTracking() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const recordId = Number(params.id);
  const [record, setRecord] = useState<CaptureRecord>();
  const [previewUrl, setPreviewUrl] = useState<string>();
  const [screenshots, setScreenshots] = useState<CapturedScreenshot[]>([]);
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(false);

  const recordStatus = record?.status;
  const isCapturing = recordStatus === 'IN_PROGRESS';
  const hasScreenshots = screenshots.length > 0;

  const refreshRecord = useCallback(() => {
    captureService
      .get(recordId)
      .then(setRecord)
      .catch((cause: unknown) =>
        setError(errorMessage(cause, 'Não foi possível consultar o registro.')),
      );
  }, [recordId]);

  useEffect(() => {
    setScreenshots(loadStoredScreenshots(recordId));
    refreshRecord();
  }, [recordId, refreshRecord]);

  const refreshPreview = useCallback(() => {
    captureService
      .getPreview(recordId)
      .then((jpeg) => setPreviewUrl(URL.createObjectURL(jpeg)))
      .catch(refreshRecord);
  }, [recordId, refreshRecord]);

  useEffect(() => {
    if (!isCapturing) return;
    refreshPreview();
    const polling = setInterval(refreshPreview, PREVIEW_REFRESH_INTERVAL_MS);
    return () => clearInterval(polling);
  }, [isCapturing, refreshPreview]);

  useEffect(() => {
    if (!previewUrl) return;
    return () => URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  useEffect(() => {
    if (recordStatus !== 'PROCESSING' && recordStatus !== 'COMPLETED') return;
    sessionStorage.removeItem(screenshotsStorageKey(recordId));
    router.replace(`/records/${recordId}`);
  }, [recordId, recordStatus, router]);

  async function sendInput(input: CaptureInput) {
    try {
      await captureService.sendInput(recordId, input);
      refreshPreview();
    } catch (cause: unknown) {
      setError(errorMessage(cause, 'Não foi possível interagir com o site.'));
      refreshRecord();
    }
  }

  async function captureScreen() {
    setError(undefined);
    setLoading(true);
    try {
      const screenshot = await captureService.captureScreenshot(recordId);
      const capturedScreenshots = [...screenshots, screenshot];
      setScreenshots(capturedScreenshots);
      sessionStorage.setItem(
        screenshotsStorageKey(recordId),
        JSON.stringify(capturedScreenshots),
      );
    } catch (cause: unknown) {
      setError(errorMessage(cause, 'Não foi possível capturar a tela.'));
      refreshRecord();
    } finally {
      setLoading(false);
    }
  }

  async function completeCapture() {
    setError(undefined);
    setLoading(true);
    try {
      setRecord(await captureService.complete(recordId));
    } catch (cause: unknown) {
      setError(errorMessage(cause, 'Não foi possível concluir a captura.'));
      refreshRecord();
    } finally {
      setLoading(false);
    }
  }

  return (
    <ScreenView
      active="capture"
      eyebrow="Pode fechar a aba: o registro continua no servidor."
      title={
        record ? statusLabels[record.status] : 'Acompanhamento do registro'
      }
    >
      {error && <p className="error">{error}</p>}
      {!record && !error && <p>Carregando o registro...</p>}
      {record && (
        <div className="row" style={{ gap: 28 }}>
          <div className="col" style={{ flex: '3 1 520px', gap: 16 }}>
            {record.status === 'FAILED' ? (
              <CaptureFailure record={record} />
            ) : (
              <CapturePreview
                previewUrl={previewUrl}
                onInput={(input) => void sendInput(input)}
              />
            )}
          </div>
          <section
            className="box col"
            style={{ flex: '2 1 360px', gap: 16 }}
            aria-label="Registro"
          >
            <dl className="dl col" style={{ gap: 12, margin: 0 }}>
              <div>
                <dt>Título</dt>
                <dd>{record.title}</dd>
              </div>
              <div>
                <dt>Endereço do site</dt>
                <dd style={{ overflowWrap: 'anywhere' }}>{record.siteUrl}</dd>
              </div>
              <div>
                <dt>Status</dt>
                <dd>
                  <span className={isCapturing ? 'chip run' : 'chip'}>
                    {statusLabels[record.status]}
                  </span>
                </dd>
              </div>
            </dl>
            {isCapturing && (
              <div className="row" style={{ gap: 12 }}>
                <button
                  className="btn sec"
                  type="button"
                  onClick={() => void captureScreen()}
                  disabled={loading}
                >
                  Capturar tela
                </button>
                <button
                  className="btn pri"
                  type="button"
                  onClick={() => void completeCapture()}
                  disabled={loading || !hasScreenshots}
                >
                  Concluir captura
                </button>
              </div>
            )}
          </section>
        </div>
      )}
      {record && (
        <CapturedScreenshots
          screenshots={screenshots}
          isCapturing={isCapturing}
        />
      )}
    </ScreenView>
  );
}

function toCaptureInput(
  event: KeyboardEvent<HTMLElement>,
): CaptureInput | null {
  if (SPECIAL_INPUT_KEYS.has(event.key)) {
    return { kind: 'key', key: event.key };
  }
  const isPrintableCharacter =
    event.key.length === 1 && !event.ctrlKey && !event.metaKey;
  if (isPrintableCharacter) {
    return { kind: 'type', text: event.key };
  }
  return null;
}

function CapturePreview({
  previewUrl,
  onInput,
}: {
  previewUrl?: string;
  onInput: (input: CaptureInput) => void;
}) {
  function sendClick(event: MouseEvent<HTMLElement>) {
    event.currentTarget.focus();
    const displayedArea = event.currentTarget.getBoundingClientRect();
    const scale = PREVIEW_WIDTH_PX / displayedArea.width;
    onInput({
      kind: 'click',
      x: Math.round((event.clientX - displayedArea.left) * scale),
      y: Math.round((event.clientY - displayedArea.top) * scale),
    });
  }

  function sendScroll(event: WheelEvent<HTMLElement>) {
    onInput({ kind: 'scroll', deltaX: event.deltaX, deltaY: event.deltaY });
  }

  function sendKey(event: KeyboardEvent<HTMLElement>) {
    const input = toCaptureInput(event);
    if (!input) return;
    event.preventDefault();
    onInput(input);
  }

  if (!previewUrl) {
    return (
      <div className="box dash" style={{ padding: 22 }}>
        Carregando a pré-visualização da captura...
      </div>
    );
  }
  return (
    <div className="col" style={{ gap: 8 }}>
      <div className="row">
        <button
          className="btn sec"
          type="button"
          onClick={() => onInput({ kind: 'back' })}
        >
          ← Voltar
        </button>
      </div>
      <div
        role="application"
        aria-label="Navegador de captura: clique, role e digite para interagir com o site"
        tabIndex={0}
        onClick={sendClick}
        onWheel={sendScroll}
        onKeyDown={sendKey}
        style={{ cursor: 'pointer', lineHeight: 0 }}
      >
        <Image
          src={previewUrl}
          alt="Pré-visualização do site no navegador de captura"
          width={PREVIEW_WIDTH_PX}
          height={PREVIEW_HEIGHT_PX}
          style={{
            width: '100%',
            height: 'auto',
            border: '1px solid var(--rule)',
          }}
          unoptimized
        />
      </div>
    </div>
  );
}

function CaptureFailure({ record }: { record: CaptureRecord }) {
  return (
    <section className="box col" style={{ gap: 12 }} aria-label="Falha">
      <h2>A captura falhou</h2>
      <p className="error">
        {record.failureReason ?? 'A sessão de captura foi encerrada.'}
      </p>
      <p>{CREDIT_REFUNDED_MESSAGE}</p>
      <div>
        <Link className="btn pri" href="/capture">
          Iniciar uma nova captura
        </Link>
      </div>
    </section>
  );
}

function CapturedScreenshots({
  screenshots,
  isCapturing,
}: {
  screenshots: CapturedScreenshot[];
  isCapturing: boolean;
}) {
  return (
    <section className="col" style={{ gap: 12 }} aria-label="Telas capturadas">
      <h2>Telas capturadas</h2>
      {!screenshots.length && (
        <p className="mut">
          {isCapturing
            ? 'Use "Capturar tela" para registrar o que aparece no navegador.'
            : 'Nenhuma tela capturada nesta aba.'}
        </p>
      )}
      {screenshots.length > 0 && (
        <div className="box" style={{ padding: 0, overflowX: 'auto' }}>
          <table className="tbl" style={{ minWidth: 720 }}>
            <thead>
              <tr>
                <th>Arquivo</th>
                <th>Tamanho</th>
                <th>SHA-256</th>
              </tr>
            </thead>
            <tbody>
              {screenshots.map((screenshot) => (
                <tr key={screenshot.id}>
                  <td style={{ fontFamily: MONOSPACE_FONT }}>
                    {screenshot.fileName}
                  </td>
                  <td>{formatFileSize(screenshot.sizeBytes)}</td>
                  <td
                    style={{
                      fontFamily: MONOSPACE_FONT,
                      overflowWrap: 'anywhere',
                    }}
                  >
                    {screenshot.sha256}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
