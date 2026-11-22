import { createHmac, timingSafeEqual } from 'node:crypto';
import { CreditPurchase } from '../../domain/entities/credit-purchase.entity';
import {
  NotificationHeaders,
  PAYMENT_METHOD,
  PaymentCharge,
  PaymentMethod,
  PaymentProvider,
  PIX_EXPIRATION_MINUTES,
  PROVIDER_PAYMENT_STATUS,
  ProviderPaymentStatus,
} from '../../domain/payment-provider.port';

export interface MercadoPagoSettings {
  accessToken: string;
  webhookSecret: string;
  publicWebhookBaseUrl: string | undefined;
}

interface MercadoPagoPixPayment {
  id: number;
  date_of_expiration?: string;
  point_of_interaction?: {
    transaction_data?: {
      qr_code?: string;
      qr_code_base64?: string;
    };
  };
}

interface MercadoPagoPreference {
  id: string;
  init_point: string;
  sandbox_init_point: string;
}

interface MercadoPagoPaymentStatus {
  status: string;
}

const MERCADO_PAGO_API_URL = 'https://api.mercadopago.com';
const WEBHOOK_PATH = '/credits/webhooks/mercado-pago';
const PIX_PAYMENT_METHOD_ID = 'pix';
const BRAZILIAN_REAL_CURRENCY_ID = 'BRL';
const CHARGE_DESCRIPTION = 'Pacote de créditos Veridit';
const PIX_PAYER_EMAIL = 'pagamentos@veridit.com.br';
const TEST_ACCESS_TOKEN_PREFIX = 'TEST-';

const SIGNATURE_HEADER = 'x-signature';
const REQUEST_ID_HEADER = 'x-request-id';
const SIGNATURE_TIMESTAMP_KEY = 'ts';
const SIGNATURE_HASH_KEY = 'v1';
const ONLY_DIGITS = /^\d+$/;

const REJECTED_PAYMENT_STATUSES = new Set([
  'rejected',
  'cancelled',
  'refunded',
  'charged_back',
]);
const APPROVED_PAYMENT_STATUS = 'approved';

const CENTS_PER_REAL = 100;
const MILLISECONDS_PER_MINUTE = 60_000;

export class MercadoPagoPaymentProvider implements PaymentProvider {
  constructor(private readonly settings: MercadoPagoSettings) {}

  createCharge(
    purchase: CreditPurchase,
    method: PaymentMethod,
  ): Promise<PaymentCharge> {
    if (method === PAYMENT_METHOD.MERCADO_PAGO) {
      return this.createCheckoutCharge(purchase);
    }
    return this.createPixCharge(purchase);
  }

  async fetchStatus(providerPaymentId: string): Promise<ProviderPaymentStatus> {
    const payment = await this.request<MercadoPagoPaymentStatus>(
      'GET',
      `/v1/payments/${encodeURIComponent(providerPaymentId)}`,
    );

    if (payment.status === APPROVED_PAYMENT_STATUS) {
      return PROVIDER_PAYMENT_STATUS.APPROVED;
    }
    if (REJECTED_PAYMENT_STATUSES.has(payment.status)) {
      return PROVIDER_PAYMENT_STATUS.REJECTED;
    }
    return PROVIDER_PAYMENT_STATUS.PENDING;
  }

  verifyNotification(
    headers: NotificationHeaders,
    body: unknown,
  ): string | null {
    const signature = this.parseSignature(
      this.headerValue(headers, SIGNATURE_HEADER),
    );
    if (!signature) {
      return null;
    }

    const notifiedPaymentId = this.notifiedPaymentId(body);
    const requestId = this.headerValue(headers, REQUEST_ID_HEADER);
    const manifest = this.buildSignedManifest(
      notifiedPaymentId,
      requestId,
      signature.timestamp,
    );

    if (!this.isSignedWithWebhookSecret(manifest, signature.hash)) {
      return null;
    }
    return notifiedPaymentId;
  }

  private async createPixCharge(
    purchase: CreditPurchase,
  ): Promise<PaymentCharge> {
    const expiresAt = this.pixExpirationFromNow();
    const payment = await this.request<MercadoPagoPixPayment>(
      'POST',
      '/v1/payments',
      {
        transaction_amount: this.toReais(purchase.totalCents),
        description: CHARGE_DESCRIPTION,
        payment_method_id: PIX_PAYMENT_METHOD_ID,
        payer: { email: PIX_PAYER_EMAIL },
        external_reference: String(purchase.id),
        date_of_expiration: expiresAt.toISOString(),
        ...this.notificationUrlField(),
      },
      { 'X-Idempotency-Key': String(purchase.id) },
    );

    const transactionData = payment.point_of_interaction?.transaction_data;
    return {
      providerPaymentId: String(payment.id),
      pixCopyPaste: transactionData?.qr_code ?? null,
      pixQrCodeBase64: transactionData?.qr_code_base64 ?? null,
      checkoutUrl: null,
      expiresAt: payment.date_of_expiration
        ? new Date(payment.date_of_expiration)
        : expiresAt,
    };
  }

  private async createCheckoutCharge(
    purchase: CreditPurchase,
  ): Promise<PaymentCharge> {
    const preference = await this.request<MercadoPagoPreference>(
      'POST',
      '/checkout/preferences',
      {
        items: [
          {
            id: String(purchase.packageId),
            title: CHARGE_DESCRIPTION,
            quantity: 1,
            currency_id: BRAZILIAN_REAL_CURRENCY_ID,
            unit_price: this.toReais(purchase.totalCents),
          },
        ],
        external_reference: String(purchase.id),
        ...this.notificationUrlField(),
      },
    );

    return {
      providerPaymentId: preference.id,
      pixCopyPaste: null,
      pixQrCodeBase64: null,
      checkoutUrl: this.isTestAccessToken()
        ? preference.sandbox_init_point
        : preference.init_point,
      expiresAt: null,
    };
  }

  private async request<ResponseBody>(
    method: 'GET' | 'POST',
    path: string,
    body?: object,
    extraHeaders: Record<string, string> = {},
  ): Promise<ResponseBody> {
    const response = await fetch(`${MERCADO_PAGO_API_URL}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${this.settings.accessToken}`,
        'Content-Type': 'application/json',
        ...extraHeaders,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });

    if (!response.ok) {
      throw new Error(
        `Mercado Pago respondeu ${response.status} em ${method} ${path}`,
      );
    }
    return (await response.json()) as ResponseBody;
  }

  private notificationUrlField(): { notification_url?: string } {
    if (!this.settings.publicWebhookBaseUrl) {
      return {};
    }
    return {
      notification_url: `${this.settings.publicWebhookBaseUrl}${WEBHOOK_PATH}`,
    };
  }

  private isTestAccessToken(): boolean {
    return this.settings.accessToken.startsWith(TEST_ACCESS_TOKEN_PREFIX);
  }

  private parseSignature(
    signatureHeader: string | null,
  ): { timestamp: string; hash: string } | null {
    if (!signatureHeader) {
      return null;
    }

    const signatureParts = new Map<string, string>();
    for (const part of signatureHeader.split(',')) {
      const [key, value] = part.split('=', 2).map((text) => text.trim());
      if (key && value) {
        signatureParts.set(key, value);
      }
    }

    const timestamp = signatureParts.get(SIGNATURE_TIMESTAMP_KEY);
    const hash = signatureParts.get(SIGNATURE_HASH_KEY);
    if (!timestamp || !ONLY_DIGITS.test(timestamp) || !hash) {
      return null;
    }
    return { timestamp, hash };
  }

  private buildSignedManifest(
    notifiedPaymentId: string | null,
    requestId: string | null,
    timestamp: string,
  ): string {
    const manifestParts: string[] = [];
    if (notifiedPaymentId) {
      manifestParts.push(`id:${notifiedPaymentId}`);
    }
    if (requestId) {
      manifestParts.push(`request-id:${requestId}`);
    }
    manifestParts.push(`ts:${timestamp}`);
    return `${manifestParts.join(';')};`;
  }

  private isSignedWithWebhookSecret(manifest: string, hash: string): boolean {
    if (!this.settings.webhookSecret) {
      return false;
    }
    const expectedHash = createHmac('sha256', this.settings.webhookSecret)
      .update(manifest)
      .digest('hex');
    const expected = Buffer.from(expectedHash);
    const received = Buffer.from(hash);
    if (expected.length !== received.length) {
      return false;
    }
    return timingSafeEqual(expected, received);
  }

  private notifiedPaymentId(body: unknown): string | null {
    if (typeof body !== 'object' || body === null) {
      return null;
    }
    const { data } = body as { data?: { id?: unknown } };
    const paymentId = data?.id;
    if (typeof paymentId === 'number') {
      return String(paymentId);
    }
    if (typeof paymentId !== 'string' || paymentId.length === 0) {
      return null;
    }
    return paymentId;
  }

  private headerValue(
    headers: NotificationHeaders,
    name: string,
  ): string | null {
    const value = headers[name];
    const firstValue = Array.isArray(value) ? value[0] : value;
    const trimmedValue = firstValue?.trim();
    if (!trimmedValue) {
      return null;
    }
    return trimmedValue;
  }

  private toReais(totalCents: number): number {
    return totalCents / CENTS_PER_REAL;
  }

  private pixExpirationFromNow(): Date {
    return new Date(
      Date.now() + PIX_EXPIRATION_MINUTES * MILLISECONDS_PER_MINUTE,
    );
  }
}
