import { Inject, Injectable, OnApplicationBootstrap } from '@nestjs/common';
import {
  MESSAGE_BROKER,
  MessageBroker,
  MessageEnvelope,
} from '../../../shared/infrastructure/messaging/message-broker.port';
import { ObservabilityService } from '../../../shared/infrastructure/observability/observability.service';
import { CaptureService } from './capture.service';

export const SESSION_CLOSED_TOPIC = 'media.session-closed';

const SESSION_CLOSE_REASON = {
  MAX_DURATION: 'MAX_DURATION',
  INACTIVITY: 'INACTIVITY',
} as const;

type SessionCloseReason =
  (typeof SESSION_CLOSE_REASON)[keyof typeof SESSION_CLOSE_REASON];

interface SessionClosedPayload {
  recordId: number;
  reason: SessionCloseReason;
  closedAt: string;
}

const FAILURE_REASON_WITHOUT_SCREENSHOTS: Record<SessionCloseReason, string> = {
  [SESSION_CLOSE_REASON.MAX_DURATION]:
    'A sessão de captura atingiu a duração máxima sem nenhuma tela capturada.',
  [SESSION_CLOSE_REASON.INACTIVITY]:
    'A sessão de captura foi encerrada por inatividade sem nenhuma tela capturada.',
};

@Injectable()
export class SessionClosedConsumer implements OnApplicationBootstrap {
  constructor(
    @Inject(MESSAGE_BROKER) private readonly broker: MessageBroker,
    private readonly captures: CaptureService,
    private readonly observability: ObservabilityService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.broker.subscribe<SessionClosedPayload>(
      SESSION_CLOSED_TOPIC,
      (message) => this.conclude(message),
    );
  }

  async conclude(
    message: MessageEnvelope<SessionClosedPayload>,
  ): Promise<void> {
    const closedSession = message.payload;
    await this.captures.concludeClosedSession({
      recordId: closedSession.recordId,
      closedAt: new Date(closedSession.closedAt),
      failureReasonWithoutScreenshots:
        FAILURE_REASON_WITHOUT_SCREENSHOTS[closedSession.reason],
      correlationId: message.correlationId,
    });
    this.observability.log('Sessão de captura encerrada pela mídia tratada.', {
      recordId: closedSession.recordId,
      reason: closedSession.reason,
      correlationId: message.correlationId,
    });
  }
}
