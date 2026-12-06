import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import * as QRCode from 'qrcode';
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

const BR_CODE_FIELD = {
  PAYLOAD_FORMAT_INDICATOR: '00',
  MERCHANT_ACCOUNT_INFORMATION: '26',
  MERCHANT_CATEGORY_CODE: '52',
  TRANSACTION_CURRENCY: '53',
  TRANSACTION_AMOUNT: '54',
  COUNTRY_CODE: '58',
  MERCHANT_NAME: '59',
  MERCHANT_CITY: '60',
  ADDITIONAL_DATA_FIELD: '62',
  CRC16: '63',
} as const;

const PIX_ACCOUNT_FIELD = {
  GLOBALLY_UNIQUE_IDENTIFIER: '00',
  PIX_KEY: '01',
} as const;

const ADDITIONAL_DATA_FIELD = {
  REFERENCE_LABEL: '05',
} as const;

const PAYLOAD_FORMAT_VERSION = '01';
const PIX_GLOBALLY_UNIQUE_IDENTIFIER = 'br.gov.bcb.pix';
const MERCHANT_CATEGORY_CODE_NOT_INFORMED = '0000';
const BRAZILIAN_REAL_CURRENCY_CODE = '986';
const BRAZIL_COUNTRY_CODE = 'BR';
const CRC16_FIELD_LENGTH = '04';

const SANDBOX_PIX_KEY = 'sandbox@veridit.invalid';
const SANDBOX_MERCHANT_NAME = 'VERIDIT SANDBOX';
const SANDBOX_MERCHANT_CITY = 'SAO PAULO';
const REFERENCE_LABEL_PREFIX = 'VERIDIT';

const CRC16_POLYNOMIAL = 0x1021;
const CRC16_INITIAL_VALUE = 0xffff;
const CENTS_PER_REAL = 100;
const MILLISECONDS_PER_MINUTE = 60_000;

@Injectable()
export class SandboxPaymentProvider implements PaymentProvider {
  private readonly approvedPaymentIds = new Set<string>();

  async createCharge(
    purchase: CreditPurchase,
    method: PaymentMethod,
  ): Promise<PaymentCharge> {
    const providerPaymentId = randomUUID();

    if (method === PAYMENT_METHOD.MERCADO_PAGO) {
      return {
        providerPaymentId,
        pixCopyPaste: null,
        pixQrCodeBase64: null,
        checkoutUrl: null,
        expiresAt: null,
      };
    }

    const pixCopyPaste = this.buildPixCopyPaste(purchase);
    const pixQrCodePng = await QRCode.toBuffer(pixCopyPaste, { type: 'png' });

    return {
      providerPaymentId,
      pixCopyPaste,
      pixQrCodeBase64: pixQrCodePng.toString('base64'),
      checkoutUrl: null,
      expiresAt: this.pixExpirationFromNow(),
    };
  }

  fetchStatus(providerPaymentId: string): Promise<ProviderPaymentStatus> {
    if (this.approvedPaymentIds.has(providerPaymentId)) {
      return Promise.resolve(PROVIDER_PAYMENT_STATUS.APPROVED);
    }
    return Promise.resolve(PROVIDER_PAYMENT_STATUS.PENDING);
  }

  verifyNotification(
    _headers: NotificationHeaders,
    body: unknown,
  ): string | null {
    if (typeof body !== 'object' || body === null) {
      return null;
    }
    const { paymentId } = body as { paymentId?: unknown };
    if (typeof paymentId !== 'string' || paymentId.length === 0) {
      return null;
    }
    return paymentId;
  }

  approvePayment(providerPaymentId: string): void {
    this.approvedPaymentIds.add(providerPaymentId);
  }

  private buildPixCopyPaste(purchase: CreditPurchase): string {
    const pixAccount =
      this.field(
        PIX_ACCOUNT_FIELD.GLOBALLY_UNIQUE_IDENTIFIER,
        PIX_GLOBALLY_UNIQUE_IDENTIFIER,
      ) + this.field(PIX_ACCOUNT_FIELD.PIX_KEY, SANDBOX_PIX_KEY);
    const additionalData = this.field(
      ADDITIONAL_DATA_FIELD.REFERENCE_LABEL,
      `${REFERENCE_LABEL_PREFIX}${purchase.id}`,
    );

    const payloadWithoutCrc =
      this.field(
        BR_CODE_FIELD.PAYLOAD_FORMAT_INDICATOR,
        PAYLOAD_FORMAT_VERSION,
      ) +
      this.field(BR_CODE_FIELD.MERCHANT_ACCOUNT_INFORMATION, pixAccount) +
      this.field(
        BR_CODE_FIELD.MERCHANT_CATEGORY_CODE,
        MERCHANT_CATEGORY_CODE_NOT_INFORMED,
      ) +
      this.field(
        BR_CODE_FIELD.TRANSACTION_CURRENCY,
        BRAZILIAN_REAL_CURRENCY_CODE,
      ) +
      this.field(
        BR_CODE_FIELD.TRANSACTION_AMOUNT,
        this.formatAmount(purchase.totalCents),
      ) +
      this.field(BR_CODE_FIELD.COUNTRY_CODE, BRAZIL_COUNTRY_CODE) +
      this.field(BR_CODE_FIELD.MERCHANT_NAME, SANDBOX_MERCHANT_NAME) +
      this.field(BR_CODE_FIELD.MERCHANT_CITY, SANDBOX_MERCHANT_CITY) +
      this.field(BR_CODE_FIELD.ADDITIONAL_DATA_FIELD, additionalData) +
      BR_CODE_FIELD.CRC16 +
      CRC16_FIELD_LENGTH;

    return payloadWithoutCrc + this.crc16(payloadWithoutCrc);
  }

  private field(id: string, value: string): string {
    const length = value.length.toString().padStart(2, '0');
    return `${id}${length}${value}`;
  }

  private formatAmount(totalCents: number): string {
    return (totalCents / CENTS_PER_REAL).toFixed(2);
  }

  private crc16(payload: string): string {
    let crc = CRC16_INITIAL_VALUE;
    for (const byte of Buffer.from(payload, 'utf8')) {
      crc ^= byte << 8;
      for (let bit = 0; bit < 8; bit++) {
        const isHighBitSet = (crc & 0x8000) !== 0;
        crc = isHighBitSet ? (crc << 1) ^ CRC16_POLYNOMIAL : crc << 1;
        crc &= 0xffff;
      }
    }
    return crc.toString(16).toUpperCase().padStart(4, '0');
  }

  private pixExpirationFromNow(): Date {
    return new Date(
      Date.now() + PIX_EXPIRATION_MINUTES * MILLISECONDS_PER_MINUTE,
    );
  }
}
