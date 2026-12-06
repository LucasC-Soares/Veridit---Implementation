import {
  Inject,
  Injectable,
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import {
  CREDITS_REPOSITORY,
  CreditPurchasePayment,
  CreditsRepository,
} from '../../domain/repositories/credits.repository';
import {
  CreditPurchase,
  PURCHASE_STATUS,
} from '../../domain/entities/credit-purchase.entity';
import {
  PAYMENT_PROVIDER,
  PaymentMethod,
  PaymentProvider,
} from '../../domain/payment-provider.port';
import { PurchaseCreditsDto } from '../dtos/credit.dto';

@Injectable()
export class CreditsService {
  constructor(
    @Inject(CREDITS_REPOSITORY) private readonly repository: CreditsRepository,
    @Inject(PAYMENT_PROVIDER)
    private readonly paymentProvider: PaymentProvider,
  ) {}

  listPackages() {
    return this.repository.listPackages();
  }

  getBalance(userId: number) {
    return this.repository.getBalance(userId);
  }

  async createPurchase(userId: number, input: PurchaseCreditsDto) {
    const creditPackage = await this.repository.findPackage(input.packageId);
    if (!creditPackage)
      throw new NotFoundException('Pacote de créditos não encontrado.');
    if (!this.isCpfValid(input.cpf))
      throw new BadRequestException('CPF inválido.');
    return this.repository.createPurchase({
      userId,
      packageId: input.packageId,
      fullName: input.fullName,
      email: input.email,
      phone: input.phone,
      cpf: input.cpf,
      postalCode: input.postalCode,
      address: input.address,
      number: input.number,
      complement: input.complement,
      neighborhood: input.neighborhood,
      city: input.city,
      state: input.state,
      totalCents: creditPackage.credits * creditPackage.pricePerCreditCents,
    });
  }

  async getPurchasePayment(
    userId: number,
    purchaseId: number,
  ): Promise<CreditPurchasePayment> {
    const purchasePayment = await this.repository.findUserPurchasePayment(
      purchaseId,
      userId,
    );
    if (!purchasePayment)
      throw new NotFoundException('Compra de créditos não encontrada.');
    return purchasePayment;
  }

  async startPayment(
    userId: number,
    purchaseId: number,
    method: PaymentMethod,
  ): Promise<CreditPurchasePayment> {
    const purchasePayment = await this.getPurchasePayment(userId, purchaseId);
    if (!this.canStartPayment(purchasePayment))
      throw new ConflictException('A compra não aceita mais pagamento.');
    if (this.hasChargeWithMethod(purchasePayment, method))
      return purchasePayment;

    const purchase = CreditPurchase.create(purchasePayment);
    const charge = await this.paymentProvider.createCharge(purchase, method);
    const isChargeSaved = await this.repository.saveChargeOfAwaitingPurchase(
      purchaseId,
      method,
      charge,
    );
    if (!isChargeSaved)
      throw new ConflictException('A compra não aceita mais pagamento.');

    return {
      ...purchasePayment,
      paymentMethod: method,
      providerPaymentId: charge.providerPaymentId,
      pixCopyPaste: charge.pixCopyPaste,
      pixQrCodeBase64: charge.pixQrCodeBase64,
      checkoutUrl: charge.checkoutUrl,
      expiresAt: charge.expiresAt,
    };
  }

  private canStartPayment(purchasePayment: CreditPurchasePayment): boolean {
    const isAwaitingPayment =
      purchasePayment.status === PURCHASE_STATUS.AWAITING_PAYMENT;
    return isAwaitingPayment && !this.isChargeExpired(purchasePayment);
  }

  private isChargeExpired(purchasePayment: CreditPurchasePayment): boolean {
    if (!purchasePayment.expiresAt) return false;
    return purchasePayment.expiresAt.getTime() <= Date.now();
  }

  private hasChargeWithMethod(
    purchasePayment: CreditPurchasePayment,
    method: PaymentMethod,
  ): boolean {
    const hasCharge = purchasePayment.providerPaymentId !== null;
    return hasCharge && purchasePayment.paymentMethod === method;
  }

  private isCpfValid(cpf: string): boolean {
    if (/^(\d)\1{10}$/.test(cpf)) return false;
    const calculate = (length: number) => {
      let sum = 0;
      for (let index = 0; index < length; index += 1)
        sum += Number(cpf[index]) * (length + 1 - index);
      const digit = (sum * 10) % 11;
      return digit === 10 ? 0 : digit;
    };
    return calculate(9) === Number(cpf[9]) && calculate(10) === Number(cpf[10]);
  }
}
