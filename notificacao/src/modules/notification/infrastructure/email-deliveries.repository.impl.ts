import { Inject, Injectable } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { DATABASE } from '../../../database/database.module';
import type { Database } from '../../../database/database.types';
import { emailDeliveries } from '../../../database/schema';
import {
  EMAIL_DELIVERY_STATUS,
  EmailDeliveriesRepository,
  EmailDeliveryKey,
  PendingEmailDelivery,
} from '../domain/email-deliveries.repository';

@Injectable()
export class EmailDeliveriesRepositoryImpl implements EmailDeliveriesRepository {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  async registerPendingDelivery(delivery: PendingEmailDelivery): Promise<void> {
    await this.db
      .insert(emailDeliveries)
      .values({ ...delivery, status: EMAIL_DELIVERY_STATUS.PENDING })
      .onConflictDoNothing();
  }

  async wasSent(delivery: EmailDeliveryKey): Promise<boolean> {
    const [registeredDelivery] = await this.db
      .select({ status: emailDeliveries.status })
      .from(emailDeliveries)
      .where(this.matchesDelivery(delivery));
    return registeredDelivery?.status === EMAIL_DELIVERY_STATUS.SENT;
  }

  async markAsSent(delivery: EmailDeliveryKey, sentAt: Date): Promise<void> {
    await this.db
      .update(emailDeliveries)
      .set({ status: EMAIL_DELIVERY_STATUS.SENT, sentAt })
      .where(this.matchesDelivery(delivery));
  }

  private matchesDelivery(delivery: EmailDeliveryKey) {
    return and(
      eq(emailDeliveries.messageId, delivery.messageId),
      eq(emailDeliveries.recipient, delivery.recipient),
    );
  }
}
