import { Inject, Injectable } from '@nestjs/common';
import { and, eq, isNotNull, lte, sql } from 'drizzle-orm';
import {
  createCipheriv,
  createHash,
  createHmac,
  createSecretKey,
  randomBytes,
} from 'node:crypto';
import { DATABASE } from '../../../../database/database.module';
import { Database, Transaction } from '../../../../database/database.types';
import {
  creditLedger,
  creditPackages,
  creditPurchases,
  outboxMessages,
} from '../../../../database/schema';
import { CreditPackage } from '../../domain/entities/credit-package.entity';
import {
  CreditPurchase,
  PURCHASE_STATUS,
} from '../../domain/entities/credit-purchase.entity';
import {
  CreatePurchaseData,
  CreditPurchasePayment,
  CreditsRepository,
} from '../../domain/repositories/credits.repository';
import {
  PaymentCharge,
  PaymentMethod,
} from '../../domain/payment-provider.port';
import { AUDIT_TRAIL, AuditTrail } from '../../domain/audit-trail.port';

const PURCHASE_AUDIT = {
  ENTITY_TYPE: 'credit_purchase',
  CREATED: 'credits.purchase.created',
  PAYMENT_STARTED: 'credits.payment.started',
  PAID: 'credits.purchase.paid',
} as const;

const LEDGER_ENTRY_TYPE = {
  PURCHASE_CREDIT: 'PURCHASE_CREDIT',
} as const;

const PAYMENT_IDEMPOTENCY_KEY_PREFIX = 'payment:';

const OUTBOX_TOPIC = {
  PAYMENT_CONFIRMED: 'email.payment-confirmed',
} as const;

@Injectable()
export class CreditsRepositoryImpl implements CreditsRepository {
  private readonly cpfSecret =
    process.env.CPF_ENCRYPTION_KEY ??
    (() => {
      throw new Error('CPF_ENCRYPTION_KEY não configurada.');
    })();

  constructor(
    @Inject(DATABASE) private readonly db: Database,
    @Inject(AUDIT_TRAIL) private readonly auditTrail: AuditTrail<Transaction>,
  ) {}

  async listPackages(): Promise<CreditPackage[]> {
    const rows = await this.db
      .select()
      .from(creditPackages)
      .where(eq(creditPackages.active, 1));
    return rows.map((row) => CreditPackage.create(row));
  }

  async getBalance(userId: number): Promise<number> {
    const [row] = await this.db
      .select({
        balance: sql<string>`coalesce(sum(${creditLedger.amount}), 0)`,
      })
      .from(creditLedger)
      .where(eq(creditLedger.userId, userId));
    return Number(row?.balance ?? 0);
  }

  async findPackage(id: number): Promise<CreditPackage | null> {
    const [row] = await this.db
      .select()
      .from(creditPackages)
      .where(eq(creditPackages.id, id));
    return row?.active === 1 ? CreditPackage.create(row) : null;
  }

  async createPurchase(data: CreatePurchaseData): Promise<CreditPurchase> {
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .insert(creditPurchases)
        .values({
          userId: data.userId,
          packageId: data.packageId,
          fullName: data.fullName,
          email: data.email.toLowerCase(),
          phone: data.phone,
          cpfCiphertext: this.encrypt(data.cpf),
          cpfBlindIndex: createHmac('sha256', this.cpfSecret)
            .update(data.cpf)
            .digest('hex'),
          postalCode: data.postalCode,
          address: data.address,
          number: data.number,
          complement: data.complement,
          neighborhood: data.neighborhood,
          city: data.city,
          state: data.state.toUpperCase(),
          totalCents: data.totalCents,
        })
        .returning();
      await this.auditTrail.record(tx, {
        userId: row.userId,
        action: PURCHASE_AUDIT.CREATED,
        entityType: PURCHASE_AUDIT.ENTITY_TYPE,
        entityId: String(row.id),
        correlationId: this.newCorrelationId(),
      });
      return CreditPurchase.create(row);
    });
  }

  async findUserPurchasePayment(
    purchaseId: number,
    userId: number,
  ): Promise<CreditPurchasePayment | null> {
    const [row] = await this.db
      .select()
      .from(creditPurchases)
      .where(
        and(
          eq(creditPurchases.id, purchaseId),
          eq(creditPurchases.userId, userId),
        ),
      );
    if (!row) return null;

    const isPaid = row.status === PURCHASE_STATUS.PAID;
    return {
      id: row.id,
      packageId: row.packageId,
      totalCents: row.totalCents,
      status: row.status,
      createdAt: row.createdAt,
      paymentMethod: row.paymentMethod,
      providerPaymentId: row.providerPaymentId,
      pixCopyPaste: row.pixCopyPaste,
      pixQrCodeBase64: row.pixQrCodeBase64,
      checkoutUrl: row.checkoutUrl,
      expiresAt: row.expiresAt,
      paidAt: row.paidAt,
      grantedCredits: isPaid ? await this.sumCreditsOfPurchase(row.id) : null,
    };
  }

  async saveChargeOfAwaitingPurchase(
    purchaseId: number,
    method: PaymentMethod,
    charge: PaymentCharge,
  ): Promise<boolean> {
    return this.db.transaction(async (tx) => {
      const [updatedPurchase] = await tx
        .update(creditPurchases)
        .set({
          paymentMethod: method,
          providerPaymentId: charge.providerPaymentId,
          pixCopyPaste: charge.pixCopyPaste,
          pixQrCodeBase64: charge.pixQrCodeBase64,
          checkoutUrl: charge.checkoutUrl,
          expiresAt: charge.expiresAt,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(creditPurchases.id, purchaseId),
            eq(creditPurchases.status, PURCHASE_STATUS.AWAITING_PAYMENT),
          ),
        )
        .returning({ id: creditPurchases.id, userId: creditPurchases.userId });
      if (!updatedPurchase) return false;

      await this.auditTrail.record(tx, {
        userId: updatedPurchase.userId,
        action: PURCHASE_AUDIT.PAYMENT_STARTED,
        entityType: PURCHASE_AUDIT.ENTITY_TYPE,
        entityId: String(updatedPurchase.id),
        correlationId: this.newCorrelationId(),
      });
      return true;
    });
  }

  async confirmAwaitingPurchasePayment(
    providerPaymentId: string,
  ): Promise<boolean> {
    const paidAt = new Date();
    return this.db.transaction(async (tx) => {
      const [paidPurchase] = await tx
        .update(creditPurchases)
        .set({
          status: PURCHASE_STATUS.PAID,
          paidAt,
          updatedAt: paidAt,
        })
        .where(
          and(
            eq(creditPurchases.providerPaymentId, providerPaymentId),
            eq(creditPurchases.status, PURCHASE_STATUS.AWAITING_PAYMENT),
          ),
        )
        .returning();
      if (!paidPurchase) return false;

      const [purchasedPackage] = await tx
        .select()
        .from(creditPackages)
        .where(eq(creditPackages.id, paidPurchase.packageId));
      const correlationId = this.newCorrelationId();

      await tx.insert(creditLedger).values({
        userId: paidPurchase.userId,
        purchaseId: paidPurchase.id,
        amount: purchasedPackage.credits,
        entryType: LEDGER_ENTRY_TYPE.PURCHASE_CREDIT,
        idempotencyKey: `${PAYMENT_IDEMPOTENCY_KEY_PREFIX}${providerPaymentId}`,
      });
      await this.auditTrail.record(tx, {
        userId: paidPurchase.userId,
        action: PURCHASE_AUDIT.PAID,
        entityType: PURCHASE_AUDIT.ENTITY_TYPE,
        entityId: String(paidPurchase.id),
        correlationId,
      });
      await tx.insert(outboxMessages).values({
        topic: OUTBOX_TOPIC.PAYMENT_CONFIRMED,
        payload: {
          fullName: paidPurchase.fullName,
          email: paidPurchase.email,
          packageName: purchasedPackage.name,
          credits: purchasedPackage.credits,
          totalCents: paidPurchase.totalCents,
          paidAt: paidAt.toISOString(),
        },
        correlationId,
      });
      return true;
    });
  }

  async listAwaitingProviderPaymentIds(): Promise<string[]> {
    const awaitingPurchases = await this.db
      .select({ providerPaymentId: creditPurchases.providerPaymentId })
      .from(creditPurchases)
      .where(
        and(
          eq(creditPurchases.status, PURCHASE_STATUS.AWAITING_PAYMENT),
          isNotNull(creditPurchases.providerPaymentId),
        ),
      );
    return awaitingPurchases.flatMap(({ providerPaymentId }) =>
      providerPaymentId ? [providerPaymentId] : [],
    );
  }

  async expireOverdueAwaitingPurchases(now: Date): Promise<number> {
    const expiredPurchases = await this.db
      .update(creditPurchases)
      .set({ status: PURCHASE_STATUS.EXPIRED, updatedAt: now })
      .where(
        and(
          eq(creditPurchases.status, PURCHASE_STATUS.AWAITING_PAYMENT),
          lte(creditPurchases.expiresAt, now),
        ),
      )
      .returning({ id: creditPurchases.id });
    return expiredPurchases.length;
  }

  private newCorrelationId(): string {
    return randomBytes(16).toString('hex');
  }

  private async sumCreditsOfPurchase(purchaseId: number): Promise<number> {
    const [row] = await this.db
      .select({
        credits: sql<string>`coalesce(sum(${creditLedger.amount}), 0)`,
      })
      .from(creditLedger)
      .where(eq(creditLedger.purchaseId, purchaseId));
    return Number(row?.credits ?? 0);
  }

  private encrypt(value: string): string {
    const key = createSecretKey(
      createHash('sha256').update(this.cpfSecret).digest(),
    );
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    const encrypted = Buffer.concat([
      cipher.update(value, 'utf8'),
      cipher.final(),
    ]);
    return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString(
      'base64url',
    );
  }
}
