'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { creditsService } from '@/services/credits.service';
import type {
  CreditBilling,
  CreditPackage,
  CreditPurchasePayment,
  PaymentMethod,
} from '@/types/veridit';
import { ScreenView } from './screen-view';

const formatCurrency = (cents: number) =>
  new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(cents / 100);

export function Credits() {
  const [packages, setPackages] = useState<CreditPackage[]>([]);
  const [selectedPackageId, setSelectedPackageId] = useState<number>();
  const [error, setError] = useState<string>();

  useEffect(() => {
    void creditsService
      .listPackages()
      .then((items) => {
        setPackages(items);
        setSelectedPackageId(items[0]?.id);
      })
      .catch((cause: unknown) => {
        setError(
          cause instanceof Error
            ? cause.message
            : 'Não foi possível carregar os pacotes.',
        );
      });
  }, []);

  const selectedPackage = packages.find(
    (item) => item.id === selectedPackageId,
  );

  return (
    <ScreenView
      active="credits"
      eyebrow="Escolha um pacote. Se a captura falhar, nada é debitado."
      title="Comprar créditos"
    >
      <div style={{ width: '100%' }}>
        <div className="steps">
          <b>01 · PACOTE</b>
          <span>02 · FATURAMENTO</span>
          <span>03 · PAGAMENTO</span>
        </div>
      </div>
      <form className="col" style={{ gap: 20 }}>
        <div className="box" style={{ padding: 0, overflowX: 'auto' }}>
          <table className="tbl" style={{ minWidth: 720 }}>
            <thead>
              <tr>
                <th>Pacote</th>
                <th>Créditos</th>
                <th>Valor por crédito</th>
                <th>Benefícios</th>
              </tr>
            </thead>
            <tbody>
              {packages.map((item) => (
                <tr key={item.id}>
                  <td>
                    <label className="rd" htmlFor={`package-${item.id}`}>
                      <input
                        type="radio"
                        name="pacote"
                        id={`package-${item.id}`}
                        checked={item.id === selectedPackageId}
                        onChange={() => setSelectedPackageId(item.id)}
                      />
                      {item.name}
                    </label>
                  </td>
                  <td>{item.credits}</td>
                  <td>{formatCurrency(item.pricePerCreditCents)}</td>
                  <td>{item.benefitsDescription}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {error && <p className="error">{error}</p>}
          {!packages.length && !error && <p>Carregando pacotes...</p>}
        </div>
        <div
          className="box dash row"
          style={{
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
            padding: '14px 22px',
          }}
        >
          <span>Total do pedido</span>
          <span>
            {selectedPackage
              ? `${selectedPackage.credits} × ${formatCurrency(selectedPackage.pricePerCreditCents)} = ${formatCurrency(selectedPackage.credits * selectedPackage.pricePerCreditCents)}`
              : 'Selecione um pacote'}
          </span>
        </div>
        <div className="row" style={{ justifyContent: 'flex-end', gap: 16 }}>
          <Link className="btn sec" href="/dashboard">
            Cancelar
          </Link>
          <Link
            className="btn pri"
            href={
              selectedPackageId
                ? `/credits/billing?packageId=${selectedPackageId}`
                : '/credits'
            }
            aria-disabled={!selectedPackageId}
          >
            Continuar para faturamento
          </Link>
        </div>
      </form>
    </ScreenView>
  );
}

const PURCHASE_STATUS = {
  AWAITING_PAYMENT: 'AWAITING_PAYMENT',
  PAID: 'PAID',
  EXPIRED: 'EXPIRED',
} as const;

const PURCHASE_DRAFT_STORAGE_KEY = 'veridit.creditPurchase';
const PURCHASE_STATUS_POLLING_INTERVAL_MS = 5_000;
const PIX_COUNTDOWN_TICK_MS = 1_000;
const SANDBOX_PIX_KEY = 'sandbox@veridit.invalid';
const PIX_QR_CODE_SIZE_PX = 180;
const MILLISECONDS_PER_SECOND = 1_000;
const SECONDS_PER_MINUTE = 60;

const paymentMethodLabels: Record<PaymentMethod, string> = {
  PIX: 'Pix',
  MERCADO_PAGO: 'Mercado Pago',
};

type CreditPurchaseDraft = {
  packageId: number;
  billing: CreditBilling;
};

type PaidPurchaseSummary = {
  purchase: CreditPurchasePayment;
  packageName: string;
  balance: number;
};

const errorMessage = (cause: unknown, fallback: string) =>
  cause instanceof Error ? cause.message : fallback;

function isSandboxCharge(purchase: CreditPurchasePayment): boolean {
  if (purchase.paymentMethod === 'MERCADO_PAGO')
    return purchase.checkoutUrl === null;
  return purchase.pixCopyPaste?.includes(SANDBOX_PIX_KEY) ?? false;
}

function isChargeExpired(
  purchase: CreditPurchasePayment,
  now: number,
): boolean {
  if (purchase.status === PURCHASE_STATUS.EXPIRED) return true;
  if (!purchase.expiresAt) return false;
  return new Date(purchase.expiresAt).getTime() <= now;
}

function formatRemainingTime(milliseconds: number): string {
  const totalSeconds = Math.max(
    0,
    Math.ceil(milliseconds / MILLISECONDS_PER_SECOND),
  );
  const minutes = Math.floor(totalSeconds / SECONDS_PER_MINUTE);
  const seconds = totalSeconds % SECONDS_PER_MINUTE;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function CreditPayment() {
  const router = useRouter();
  const [draft, setDraft] = useState<CreditPurchaseDraft>();
  const [purchase, setPurchase] = useState<CreditPurchasePayment>();
  const [now, setNow] = useState(() => Date.now());
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const raw = sessionStorage.getItem(PURCHASE_DRAFT_STORAGE_KEY);
    if (!raw) {
      router.replace('/credits');
      return;
    }
    try {
      setDraft(JSON.parse(raw) as CreditPurchaseDraft);
    } catch {
      sessionStorage.removeItem(PURCHASE_DRAFT_STORAGE_KEY);
      router.replace('/credits');
    }
  }, [router]);

  const purchaseId = purchase?.id;
  const purchaseStatus = purchase?.status;
  const chargeExpired = purchase ? isChargeExpired(purchase, now) : false;
  const awaitingPayment =
    purchaseStatus === PURCHASE_STATUS.AWAITING_PAYMENT && !chargeExpired;

  useEffect(() => {
    if (purchaseId === undefined || !awaitingPayment) return;
    const polling = setInterval(() => {
      creditsService
        .getPurchase(purchaseId)
        .then(setPurchase)
        .catch((cause: unknown) =>
          setError(
            errorMessage(cause, 'Não foi possível consultar o pagamento.'),
          ),
        );
    }, PURCHASE_STATUS_POLLING_INTERVAL_MS);
    return () => clearInterval(polling);
  }, [purchaseId, awaitingPayment]);

  useEffect(() => {
    if (!awaitingPayment) return;
    const countdown = setInterval(
      () => setNow(Date.now()),
      PIX_COUNTDOWN_TICK_MS,
    );
    return () => clearInterval(countdown);
  }, [awaitingPayment]);

  useEffect(() => {
    if (purchaseId === undefined || purchaseStatus !== PURCHASE_STATUS.PAID)
      return;
    sessionStorage.removeItem(PURCHASE_DRAFT_STORAGE_KEY);
    router.replace(`/credits/confirmed?purchaseId=${purchaseId}`);
  }, [purchaseId, purchaseStatus, router]);

  async function pay(method: PaymentMethod) {
    if (!draft) return;
    setError(undefined);
    setLoading(true);
    try {
      const payablePurchase =
        purchase && !isChargeExpired(purchase, Date.now())
          ? purchase
          : await creditsService.createPurchase(draft.packageId, draft.billing);
      setPurchase(
        await creditsService.startPayment(payablePurchase.id, method),
      );
      setNow(Date.now());
    } catch (cause: unknown) {
      setError(errorMessage(cause, 'Não foi possível gerar a cobrança.'));
    } finally {
      setLoading(false);
    }
  }

  async function simulateApprovedPayment() {
    if (!purchase) return;
    setError(undefined);
    setLoading(true);
    try {
      setPurchase(await creditsService.approveSandboxPayment(purchase.id));
    } catch (cause: unknown) {
      setError(errorMessage(cause, 'Não foi possível aprovar o pagamento.'));
    } finally {
      setLoading(false);
    }
  }

  const pixCharge =
    awaitingPayment && purchase?.paymentMethod === 'PIX' ? purchase : undefined;
  const checkoutCharge =
    awaitingPayment && purchase?.paymentMethod === 'MERCADO_PAGO'
      ? purchase
      : undefined;

  return (
    <ScreenView
      active="credits"
      eyebrow="Duas formas de pagar; escolha uma."
      title="Pagamento"
    >
      <div style={{ width: '100%' }}>
        <div className="steps">
          <span>01 · PACOTE</span>
          <span>02 · FATURAMENTO</span>
          <b>03 · PAGAMENTO</b>
        </div>
      </div>
      <div className="row" style={{ gap: 28 }}>
        <section
          className="box col"
          style={{ flex: '1 1 440px' }}
          aria-label="Mercado Pago"
        >
          <h3>Opção A</h3>
          <h2>Mercado Pago</h2>
          <p>
            Você sai para a página do Mercado Pago e volta ao Veridit depois de
            pagar.
          </p>
          {checkoutCharge?.checkoutUrl ? (
            <a
              className="btn pri"
              href={checkoutCharge.checkoutUrl}
              target="_blank"
              rel="noreferrer"
            >
              Abrir o checkout do Mercado Pago
            </a>
          ) : (
            <button
              className="btn pri"
              type="button"
              onClick={() => void pay('MERCADO_PAGO')}
              disabled={loading || !draft || Boolean(checkoutCharge)}
            >
              Pagar com Mercado Pago
            </button>
          )}
          {checkoutCharge && !checkoutCharge.checkoutUrl && (
            <p className="sm mut">
              O provedor simulado não tem página de checkout.
            </p>
          )}
        </section>
        <section
          className="box col"
          style={{ flex: '1 1 440px' }}
          aria-label="Pix do Veridit"
        >
          <h3>Opção B</h3>
          <h2>Pix do Veridit</h2>
          {pixCharge ? (
            <PixCharge purchase={pixCharge} now={now} />
          ) : (
            <>
              <p>O Veridit gera o QR Code e o código Pix copia e cola.</p>
              <button
                className="btn sec"
                type="button"
                onClick={() => void pay('PIX')}
                disabled={loading || !draft}
              >
                Pagar com Pix
              </button>
            </>
          )}
        </section>
      </div>
      {purchase && awaitingPayment && (
        <section className="box dash col" style={{ width: '100%' }}>
          <dl className="dl g2">
            <div>
              <dt>Total</dt>
              <dd>{formatCurrency(purchase.totalCents)}</dd>
            </div>
            <div>
              <dt>Situação</dt>
              <dd>
                <span className="chip run">Aguardando pagamento</span>
              </dd>
            </div>
          </dl>
          <p className="sm mut">
            Os créditos são liberados quando o provedor confirma o pagamento.
            Esta tela acompanha a confirmação sozinha.
          </p>
          {isSandboxCharge(purchase) && (
            <button
              className="btn pri"
              type="button"
              onClick={() => void simulateApprovedPayment()}
              disabled={loading}
            >
              Simular pagamento aprovado
            </button>
          )}
        </section>
      )}
      {purchase?.paymentMethod && chargeExpired && (
        <section className="box dash col" style={{ width: '100%' }}>
          <h3>Cobrança expirada</h3>
          <p>O prazo de pagamento terminou e nenhum crédito foi concedido.</p>
          <button
            className="btn pri"
            type="button"
            onClick={() => void pay(purchase.paymentMethod ?? 'PIX')}
            disabled={loading || !draft}
          >
            Gerar nova compra
          </button>
        </section>
      )}
      {error && <p className="error">{error}</p>}
      <Link className="lk" href="/credits">
        Voltar aos pacotes
      </Link>
    </ScreenView>
  );
}

function PixCharge({
  purchase,
  now,
}: {
  purchase: CreditPurchasePayment;
  now: number;
}) {
  const [copyFeedback, setCopyFeedback] = useState<string>();

  async function copyPixCode() {
    try {
      await navigator.clipboard.writeText(purchase.pixCopyPaste ?? '');
      setCopyFeedback('Código copiado.');
    } catch {
      setCopyFeedback('Não foi possível copiar; selecione o código acima.');
    }
  }

  return (
    <div
      className="row"
      style={{ flexWrap: 'nowrap', gap: 20, alignItems: 'flex-start' }}
    >
      {purchase.pixQrCodeBase64 && (
        <Image
          src={`data:image/png;base64,${purchase.pixQrCodeBase64}`}
          alt="QR Code do Pix"
          width={PIX_QR_CODE_SIZE_PX}
          height={PIX_QR_CODE_SIZE_PX}
          unoptimized
        />
      )}
      <div className="col" style={{ gap: 8, minWidth: 0 }}>
        <span className="sm mut">Pix copia e cola</span>
        <span
          style={{
            fontFamily: "'IBM Plex Mono', monospace",
            wordBreak: 'break-all',
          }}
        >
          {purchase.pixCopyPaste}
        </span>
        <button
          className="btn sec"
          type="button"
          onClick={() => void copyPixCode()}
        >
          Copiar código
        </button>
        {copyFeedback && <span className="sm mut">{copyFeedback}</span>}
        {purchase.expiresAt && (
          <span className="sm mut">
            Expira em{' '}
            {formatRemainingTime(new Date(purchase.expiresAt).getTime() - now)}
          </span>
        )}
      </div>
    </div>
  );
}

export function CreditPurchaseConfirmed() {
  const [summary, setSummary] = useState<PaidPurchaseSummary>();
  const [error, setError] = useState<string>();

  useEffect(() => {
    const purchaseId = Number(
      new URLSearchParams(window.location.search).get('purchaseId'),
    );
    if (!Number.isInteger(purchaseId) || purchaseId <= 0) {
      setError('Compra não informada.');
      return;
    }
    Promise.all([
      creditsService.getPurchase(purchaseId),
      creditsService.listPackages(),
      creditsService.getBalance(),
    ])
      .then(([purchase, packages, { balance }]) =>
        setSummary({
          purchase,
          packageName:
            packages.find((item) => item.id === purchase.packageId)?.name ??
            `#${purchase.packageId}`,
          balance,
        }),
      )
      .catch((cause: unknown) =>
        setError(errorMessage(cause, 'Não foi possível carregar a compra.')),
      );
  }, []);

  const isPaid = summary?.purchase.status === PURCHASE_STATUS.PAID;

  return (
    <ScreenView
      active="credits"
      eyebrow={
        isPaid
          ? 'Os créditos já estão na sua conta.'
          : 'Os créditos são liberados após a confirmação do pagamento.'
      }
      title={isPaid ? 'Pagamento confirmado' : 'Aguardando pagamento'}
    >
      {summary && isPaid ? (
        <PaidPurchaseReceipt summary={summary} />
      ) : (
        <section className="box dash col" style={{ maxWidth: 620 }}>
          {error && <p className="error">{error}</p>}
          {!error && !summary && <p>Carregando compra...</p>}
          {summary && (
            <p>
              O pagamento ainda não foi confirmado pelo provedor. O saldo só é
              atualizado depois da confirmação.
            </p>
          )}
          <Link className="btn pri" href="/dashboard">
            Voltar ao início
          </Link>
        </section>
      )}
    </ScreenView>
  );
}

function PaidPurchaseReceipt({ summary }: { summary: PaidPurchaseSummary }) {
  const { purchase, packageName, balance } = summary;
  return (
    <>
      <section
        className="box dash col"
        style={{ maxWidth: 620 }}
        aria-label="Recibo"
      >
        <h2>Resumo da compra</h2>
        <dl className="dl g2">
          <div>
            <dt>Pacote</dt>
            <dd>{packageName}</dd>
          </div>
          <div>
            <dt>Créditos adicionados</dt>
            <dd>{purchase.grantedCredits}</dd>
          </div>
          <div>
            <dt>Forma de pagamento</dt>
            <dd>
              {purchase.paymentMethod
                ? paymentMethodLabels[purchase.paymentMethod]
                : '—'}
            </dd>
          </div>
          <div>
            <dt>Total pago</dt>
            <dd>{formatCurrency(purchase.totalCents)}</dd>
          </div>
          <div>
            <dt>Novo saldo</dt>
            <dd>{balance} créditos</dd>
          </div>
        </dl>
        <p className="success">
          Enviamos a confirmação da compra para o seu email.
        </p>
      </section>
      <div className="row" style={{ gap: 16 }}>
        <Link className="btn pri" href="/capture">
          Fazer um registro agora
        </Link>
        <Link className="btn sec" href="/dashboard">
          Voltar ao início
        </Link>
      </div>
    </>
  );
}
