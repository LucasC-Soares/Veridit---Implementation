import { CreditsRepository } from '../../domain/repositories/credits.repository';
import {
  PaymentProvider,
  PROVIDER_PAYMENT_STATUS,
  ProviderPaymentStatus,
} from '../../domain/payment-provider.port';
import { PaymentConfirmationService } from './payment-confirmation.service';

describe('PaymentConfirmationService', () => {
  const approvedPaymentId = 'pagamento-aprovado-123';

  let confirmAwaitingPurchasePayment: jest.Mock<Promise<boolean>, [string]>;
  let fetchProviderStatus: jest.Mock<Promise<ProviderPaymentStatus>, [string]>;
  let service: PaymentConfirmationService;

  beforeEach(() => {
    confirmAwaitingPurchasePayment = jest.fn();
    fetchProviderStatus = jest.fn();
    const repository = {
      confirmAwaitingPurchasePayment,
    } as unknown as CreditsRepository;
    const paymentProvider = {
      fetchStatus: fetchProviderStatus,
    } as unknown as PaymentProvider;
    service = new PaymentConfirmationService(repository, paymentProvider);
  });

  it('não lança créditos de novo quando a notificação se repete', async () => {
    fetchProviderStatus.mockResolvedValue(PROVIDER_PAYMENT_STATUS.APPROVED);
    confirmAwaitingPurchasePayment
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce(false);

    const firstNotificationGrantedCredits =
      await service.confirmApprovedPayment(approvedPaymentId);
    const repeatedNotificationGrantedCredits =
      await service.confirmApprovedPayment(approvedPaymentId);

    expect(firstNotificationGrantedCredits).toBe(true);
    expect(repeatedNotificationGrantedCredits).toBe(false);
    expect(confirmAwaitingPurchasePayment).toHaveBeenCalledTimes(2);
    expect(confirmAwaitingPurchasePayment).toHaveBeenNthCalledWith(
      2,
      approvedPaymentId,
    );
  });

  it.each([PROVIDER_PAYMENT_STATUS.PENDING, PROVIDER_PAYMENT_STATUS.REJECTED])(
    'não lança créditos quando o provedor informa o status %s',
    async (providerStatus) => {
      fetchProviderStatus.mockResolvedValue(providerStatus);

      const grantedCredits =
        await service.confirmApprovedPayment(approvedPaymentId);

      expect(grantedCredits).toBe(false);
      expect(fetchProviderStatus).toHaveBeenCalledWith(approvedPaymentId);
      expect(confirmAwaitingPurchasePayment).not.toHaveBeenCalled();
    },
  );
});
