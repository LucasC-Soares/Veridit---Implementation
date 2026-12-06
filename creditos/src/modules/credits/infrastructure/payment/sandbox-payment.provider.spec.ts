import * as QRCode from 'qrcode';
import {
  CreditPurchase,
  PURCHASE_STATUS,
} from '../../domain/entities/credit-purchase.entity';
import { PAYMENT_METHOD } from '../../domain/payment-provider.port';
import { SandboxPaymentProvider } from './sandbox-payment.provider';

const CRC16_CCITT_FALSE_CHECK_INPUT = '123456789';
const CRC16_CCITT_FALSE_CHECK_VALUE = '29B1';
const CRC16_FIELD_PREFIX = '6304';
const CRC16_HEX_LENGTH = 4;
const PNG_SIGNATURE = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);

function referenceCrc16CcittFalse(payload: string): string {
  let crc = 0xffff;
  for (const byte of Buffer.from(payload, 'utf8')) {
    for (let bit = 7; bit >= 0; bit--) {
      const inputBit = (byte >> bit) & 1;
      const crcHighBit = (crc >> 15) & 1;
      crc = (crc << 1) & 0xffff;
      if ((inputBit ^ crcHighBit) === 1) {
        crc ^= 0x1021;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(CRC16_HEX_LENGTH, '0');
}

describe('SandboxPaymentProvider', () => {
  const purchaseAwaitingPayment = CreditPurchase.create({
    id: 42,
    packageId: 1,
    totalCents: 4990,
    status: PURCHASE_STATUS.AWAITING_PAYMENT,
    createdAt: new Date(),
  });

  let provider: SandboxPaymentProvider;

  beforeEach(() => {
    provider = new SandboxPaymentProvider();
  });

  it('usa um CRC16 de referência que reproduz o valor de conferência do CRC-16/CCITT-FALSE', () => {
    expect(referenceCrc16CcittFalse(CRC16_CCITT_FALSE_CHECK_INPUT)).toBe(
      CRC16_CCITT_FALSE_CHECK_VALUE,
    );
  });

  it('gera o copia-e-cola do PIX terminado por um CRC16 válido', async () => {
    const charge = await provider.createCharge(
      purchaseAwaitingPayment,
      PAYMENT_METHOD.PIX,
    );

    const pixCopyPaste = charge.pixCopyPaste!;
    const payloadCoveredByCrc = pixCopyPaste.slice(0, -CRC16_HEX_LENGTH);
    const informedCrc = pixCopyPaste.slice(-CRC16_HEX_LENGTH);

    expect(payloadCoveredByCrc.endsWith(CRC16_FIELD_PREFIX)).toBe(true);
    expect(informedCrc).toBe(referenceCrc16CcittFalse(payloadCoveredByCrc));
  });

  it('gera o QR Code como PNG em base64 do mesmo copia-e-cola', async () => {
    const charge = await provider.createCharge(
      purchaseAwaitingPayment,
      PAYMENT_METHOD.PIX,
    );

    const qrCodePng = Buffer.from(charge.pixQrCodeBase64!, 'base64');
    const expectedQrCodePng = await QRCode.toBuffer(charge.pixCopyPaste!, {
      type: 'png',
    });

    expect(qrCodePng.subarray(0, PNG_SIGNATURE.length)).toEqual(PNG_SIGNATURE);
    expect(qrCodePng.equals(expectedQrCodePng)).toBe(true);
  });
});
