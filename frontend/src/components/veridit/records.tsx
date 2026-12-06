'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { captureService } from '@/services/capture.service';
import type {
  CaptureDetails,
  CaptureRecordPage,
  CaptureStatus,
  RecordArtifact,
  RecordedDataType,
} from '@/types/veridit';
import { ScreenView } from './screen-view';

const RECORDS_PAGE_SIZE = 20;
const FIRST_PAGE = 1;
const PROCESSING_REFRESH_INTERVAL_MS = 5_000;
const BYTES_PER_KILOBYTE = 1_024;
const MONOSPACE_FONT = "'IBM Plex Mono', monospace";
const EMPTY_VALUE = '—';

const statusLabels: Record<CaptureStatus, string> = {
  IN_PROGRESS: 'Em andamento',
  PROCESSING: 'Em processamento',
  COMPLETED: 'Concluído',
  FAILED: 'Falhou',
};

const recordedDataTypeLabels: Record<RecordedDataType, string> = {
  SCREENSHOT: 'Imagem',
  VIDEO: 'Vídeo',
};

const artifactTypeLabels: Record<string, string> = {
  SCREENSHOT: 'Imagem',
  VIDEO: 'Vídeo',
  REPORT: 'Relatório (PDF)',
  ZIP: 'Arquivo ZIP',
};

const errorMessage = (cause: unknown, fallback: string) =>
  cause instanceof Error ? cause.message : fallback;

export function formatDateTime(isoDate: string | null): string {
  if (!isoDate) return EMPTY_VALUE;
  const date = new Date(isoDate);
  const time = date.toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  });
  return `${date.toLocaleDateString('pt-BR')} ${time}`;
}

function formatDateTimeWithSeconds(isoDate: string | null): string {
  if (!isoDate) return EMPTY_VALUE;
  const date = new Date(isoDate);
  return `${date.toLocaleDateString('pt-BR')} ${date.toLocaleTimeString('pt-BR')}`;
}

function formatFileSize(sizeBytes: number): string {
  const sizeKilobytes = sizeBytes / BYTES_PER_KILOBYTE;
  return `${sizeKilobytes.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} KB`;
}

function countLabel(count: number, singular: string, plural: string) {
  return `${count} ${count === 1 ? singular : plural}`;
}

function isActiveStatus(status: CaptureStatus): boolean {
  return status === 'IN_PROGRESS' || status === 'PROCESSING';
}

function saveDownloadedFile(file: Blob, fileName: string) {
  const fileUrl = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = fileUrl;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(fileUrl);
}

export function CaptureStatusChip({ status }: { status: CaptureStatus }) {
  const failedStyle =
    status === 'FAILED'
      ? { borderColor: 'var(--stamp)', color: 'var(--stamp)' }
      : undefined;
  return (
    <span
      className={isActiveStatus(status) ? 'chip run' : 'chip'}
      style={failedStyle}
    >
      {statusLabels[status]}
    </span>
  );
}

function RecordLink({ id, status }: { id: number; status: CaptureStatus }) {
  if (status === 'IN_PROGRESS') {
    return (
      <Link className="lk" href={`/capture/${id}`}>
        Acompanhar
      </Link>
    );
  }
  return (
    <Link className="lk" href={`/records/${id}`}>
      Ver detalhes
    </Link>
  );
}

export function RecordsList() {
  const [page, setPage] = useState(FIRST_PAGE);
  const [recordPage, setRecordPage] = useState<CaptureRecordPage>();
  const [error, setError] = useState<string>();

  useEffect(() => {
    setError(undefined);
    captureService
      .list(page, RECORDS_PAGE_SIZE)
      .then(setRecordPage)
      .catch((cause: unknown) =>
        setError(errorMessage(cause, 'Não foi possível listar os registros.')),
      );
  }, [page]);

  const records = recordPage?.data ?? [];
  const pagination = recordPage?.pagination;
  const hasPreviousPage = page > FIRST_PAGE;
  const hasNextPage = pagination ? page < pagination.totalPages : false;

  return (
    <ScreenView
      active="records"
      eyebrow="Registros realizados pelo usuário."
      title="Meus registros"
    >
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <Link className="btn pri" href="/capture">
          Novo registro
        </Link>
      </div>
      {error && <p className="error">{error}</p>}
      <div className="box" style={{ padding: 0, overflowX: 'auto' }}>
        <table className="tbl" style={{ minWidth: 760 }}>
          <thead>
            <tr>
              <th scope="col">Título</th>
              <th scope="col">Data/hora início</th>
              <th scope="col">Data/hora fim</th>
              <th scope="col">Status</th>
              <th scope="col">Detalhes</th>
            </tr>
          </thead>
          <tbody>
            {!recordPage && !error && (
              <tr>
                <td colSpan={5}>Carregando os registros...</td>
              </tr>
            )}
            {recordPage && !records.length && (
              <tr>
                <td colSpan={5}>Você ainda não possui registros.</td>
              </tr>
            )}
            {records.map((record) => (
              <tr key={record.id}>
                <td>{record.title}</td>
                <td>{formatDateTime(record.startedAt)}</td>
                <td>{formatDateTime(record.finishedAt)}</td>
                <td>
                  <CaptureStatusChip status={record.status} />
                </td>
                <td>
                  <RecordLink id={record.id} status={record.status} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {pagination && pagination.total > 0 && (
        <div
          className="row"
          style={{ justifyContent: 'space-between', alignItems: 'center' }}
        >
          <span className="mut sm">
            {countLabel(pagination.total, 'registro', 'registros')} · página{' '}
            {pagination.page} de {pagination.totalPages}
          </span>
          <div className="row" style={{ gap: 12 }}>
            <button
              className="btn sec"
              type="button"
              onClick={() => setPage(page - 1)}
              disabled={!hasPreviousPage}
            >
              Anterior
            </button>
            <button
              className="btn sec"
              type="button"
              onClick={() => setPage(page + 1)}
              disabled={!hasNextPage}
            >
              Próxima
            </button>
          </div>
        </div>
      )}
    </ScreenView>
  );
}

export function RecordDetails() {
  const params = useParams<{ id: string }>();
  const recordId = Number(params.id);
  const [record, setRecord] = useState<CaptureDetails>();
  const [error, setError] = useState<string>();
  const [downloading, setDownloading] = useState(false);

  const recordStatus = record?.status;
  const isProcessing = recordStatus === 'PROCESSING';
  const isCompleted = recordStatus === 'COMPLETED';

  const refreshDetails = useCallback(() => {
    captureService
      .getDetails(recordId)
      .then(setRecord)
      .catch((cause: unknown) =>
        setError(errorMessage(cause, 'Não foi possível consultar o registro.')),
      );
  }, [recordId]);

  useEffect(() => {
    refreshDetails();
  }, [refreshDetails]);

  useEffect(() => {
    if (!isProcessing) return;
    const polling = setInterval(refreshDetails, PROCESSING_REFRESH_INTERVAL_MS);
    return () => clearInterval(polling);
  }, [isProcessing, refreshDetails]);

  async function download(fetchFile: () => Promise<Blob>, fileName: string) {
    setError(undefined);
    setDownloading(true);
    try {
      saveDownloadedFile(await fetchFile(), fileName);
    } catch (cause: unknown) {
      setError(errorMessage(cause, 'Não foi possível baixar o arquivo.'));
    } finally {
      setDownloading(false);
    }
  }

  const downloadReport = () =>
    download(
      () => captureService.downloadReport(recordId),
      `veridit-registro-${recordId}-relatorio.pdf`,
    );
  const downloadZip = () =>
    download(
      () => captureService.downloadZip(recordId),
      `veridit-registro-${recordId}.zip`,
    );

  return (
    <ScreenView
      active="records"
      eyebrow={record ? record.siteUrl : 'Registro realizado pelo usuário.'}
      title={record ? record.title : 'Detalhes do registro'}
    >
      <Link className="lk" href="/records">
        ← Meus registros
      </Link>
      {error && <p className="error">{error}</p>}
      {!record && !error && <p>Carregando o registro...</p>}
      {record && (
        <>
          <div className="row" style={{ gap: 28 }}>
            <RecordData record={record} />
            <section
              className="box col"
              style={{ flex: '1 1 300px', gap: 16 }}
              aria-label="Baixar"
            >
              <h2>Baixar</h2>
              <button
                className="btn pri full"
                type="button"
                onClick={() => void downloadReport()}
                disabled={!isCompleted || downloading}
              >
                Baixar relatório (PDF)
              </button>
              <button
                className="btn full"
                type="button"
                onClick={() => void downloadZip()}
                disabled={!isCompleted || downloading}
              >
                Baixar ZIP
              </button>
              <DownloadAvailability record={record} />
            </section>
          </div>
          <CaptureSession record={record} />
          <RecordArtifacts artifacts={record.artifacts} />
        </>
      )}
    </ScreenView>
  );
}

function RecordData({ record }: { record: CaptureDetails }) {
  const recordedDataTypes = record.recordedDataTypes
    .map((dataType) => recordedDataTypeLabels[dataType])
    .join(' · ');
  return (
    <section
      className="box col"
      style={{ flex: '3 1 520px', gap: 16 }}
      aria-label="Dados do registro"
    >
      <h2>Dados do registro</h2>
      <dl className="dl g2" style={{ margin: 0 }}>
        <div>
          <dt>ID gerado pelo sistema</dt>
          <dd style={{ fontFamily: MONOSPACE_FONT }}>{record.id}</dd>
        </div>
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
            <CaptureStatusChip status={record.status} />
          </dd>
        </div>
        <div>
          <dt>Data/hora de início</dt>
          <dd>{formatDateTimeWithSeconds(record.startedAt)}</dd>
        </div>
        <div>
          <dt>Data/hora de fim</dt>
          <dd>{formatDateTimeWithSeconds(record.finishedAt)}</dd>
        </div>
        <div>
          <dt>Tipos de dados registrados</dt>
          <dd>{recordedDataTypes || EMPTY_VALUE}</dd>
        </div>
        <div>
          <dt>Informações dos dados</dt>
          <dd>
            {countLabel(record.screenshotCount, 'imagem', 'imagens')} ·{' '}
            {countLabel(record.videoCount, 'vídeo', 'vídeos')}
          </dd>
        </div>
        <div>
          <dt>Usuário responsável</dt>
          <dd>{record.responsibleName ?? EMPTY_VALUE}</dd>
        </div>
      </dl>
    </section>
  );
}

function DownloadAvailability({ record }: { record: CaptureDetails }) {
  if (record.status === 'COMPLETED') {
    return (
      <p className="sm mut">
        Confira cada arquivo baixado com o SHA-256 da lista de artefatos.
      </p>
    );
  }
  if (record.status === 'FAILED') {
    return (
      <p className="error">
        {record.failureReason ?? 'O registro não foi concluído.'}
      </p>
    );
  }
  if (record.status === 'IN_PROGRESS') {
    return (
      <Link className="lk" href={`/capture/${record.id}`}>
        A captura ainda está em andamento. Acompanhar
      </Link>
    );
  }
  return (
    <p className="sm mut">
      Gerando o relatório e o ZIP. Esta tela é atualizada automaticamente.
    </p>
  );
}

function CaptureSession({ record }: { record: CaptureDetails }) {
  const { browserVersion, userAgent, viewport } = record.session;
  return (
    <section className="box col" style={{ gap: 16 }} aria-label="Sessão">
      <h2>Sessão de captura</h2>
      <dl className="dl g2" style={{ margin: 0 }}>
        <div>
          <dt>Versão do navegador</dt>
          <dd style={{ fontFamily: MONOSPACE_FONT }}>
            {browserVersion ?? EMPTY_VALUE}
          </dd>
        </div>
        <div>
          <dt>Resolução da janela</dt>
          <dd style={{ fontFamily: MONOSPACE_FONT }}>
            {viewport ?? EMPTY_VALUE}
          </dd>
        </div>
        <div style={{ gridColumn: '1 / -1' }}>
          <dt>Agente do usuário</dt>
          <dd style={{ fontFamily: MONOSPACE_FONT, overflowWrap: 'anywhere' }}>
            {userAgent ?? EMPTY_VALUE}
          </dd>
        </div>
      </dl>
    </section>
  );
}

function RecordArtifacts({ artifacts }: { artifacts: RecordArtifact[] }) {
  return (
    <section className="col" style={{ gap: 12 }} aria-label="Artefatos">
      <h2>Artefatos</h2>
      {!artifacts.length && <p className="mut">Nenhum artefato registrado.</p>}
      {artifacts.length > 0 && (
        <div className="box" style={{ padding: 0, overflowX: 'auto' }}>
          <table className="tbl" style={{ minWidth: 760 }}>
            <thead>
              <tr>
                <th scope="col">Tipo</th>
                <th scope="col">Arquivo</th>
                <th scope="col">Tamanho</th>
                <th scope="col">SHA-256</th>
              </tr>
            </thead>
            <tbody>
              {artifacts.map((artifact) => (
                <tr key={artifact.id}>
                  <td>
                    {artifactTypeLabels[artifact.artifactType] ??
                      artifact.artifactType}
                  </td>
                  <td style={{ fontFamily: MONOSPACE_FONT }}>
                    {artifact.fileName}
                  </td>
                  <td>{formatFileSize(artifact.sizeBytes)}</td>
                  <td
                    style={{
                      fontFamily: MONOSPACE_FONT,
                      overflowWrap: 'anywhere',
                    }}
                  >
                    {artifact.sha256}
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
