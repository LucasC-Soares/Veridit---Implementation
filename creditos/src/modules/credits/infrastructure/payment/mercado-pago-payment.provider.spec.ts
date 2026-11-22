import { createHmac } from 'node:crypto';
import { MercadoPagoPaymentProvider } from './mercado-pago-payment.provider';

const webhookSecret = 'segredo-de-teste-do-webhook';
const notifiedPaymentId = '123456789';
const requestId = 'bb56a2f1-6aae-46ac-982e-9dcd3581d08e';
const signatureTimestamp = '1704908010';

function signManifest(manifest: string, secret: string): string {
  return createHmac('sha256', secret).update(manifest).digest('hex');
}

const signedManifest = `id:${notifiedPaymentId};request-id:${requestId};ts:${signatureTimestamp};`;
const validHash = signManifest(signedManifest, webhookSecret);
const paymentNotificationBody = {
  type: 'payment',
  action: 'payment.updated',
  data: { id: notifiedPaymentId },
};

describe('MercadoPagoPaymentProvider', () => {
  const provider = new MercadoPagoPaymentProvider({
    accessToken: 'TEST-token-de-teste',
    webhookSecret,
    publicWebhookBaseUrl: undefined,
  });

  it('aceita a notificação assinada com a chave do webhook e devolve o id do pagamento', () => {
    const headers = {
      'x-signature': `ts=${signatureTimestamp},v1=${validHash}`,
      'x-request-id': requestId,
    };

    expect(provider.verifyNotification(headers, paymentNotificationBody)).toBe(
      notifiedPaymentId,
    );
  });

  const alteredHash = signManifest(signedManifest, 'outra-chave');

  it.each([
    [
      'a assinatura foi alterada',
      { 'x-signature': `ts=${signatureTimestamp},v1=${alteredHash}` },
    ],
    ['o ts está ausente', { 'x-signature': `v1=${validHash}` }],
    ['o cabeçalho x-signature está ausente', {}],
  ])('recusa a notificação quando %s', (_case, signatureHeaders) => {
    const headers = { ...signatureHeaders, 'x-request-id': requestId };

    expect(
      provider.verifyNotification(headers, paymentNotificationBody),
    ).toBeNull();
  });
});
