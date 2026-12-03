import { HttpException, HttpStatus } from '@nestjs/common';
import { ContentRecord } from '../../domain/entities/content-record.entity';
import {
  EgressPolicy,
  MediaSessionOpening,
  MediaSessions,
} from '../../domain/media-sessions.port';
import { CaptureRepository } from '../../domain/repositories/capture.repository';
import { UsersDirectory } from '../../domain/users-directory.port';
import { CaptureService } from '../capture.service';
import { StartCaptureUseCase } from './start-capture.use-case';

type CaptureObservability = ConstructorParameters<typeof CaptureService>[4];

describe('StartCaptureUseCase', () => {
  const userWithoutCredits = 7;
  const captureRequest = {
    title: 'Publicação ofensiva',
    siteUrl: 'https://example.com/publicacao',
  };

  let startWithCreditDebit: jest.Mock<
    Promise<ContentRecord | null>,
    [ContentRecord, string]
  >;
  let openMediaSession: jest.Mock<
    Promise<MediaSessionOpening>,
    [number, string]
  >;
  let useCase: StartCaptureUseCase;

  beforeEach(() => {
    startWithCreditDebit = jest.fn();
    openMediaSession = jest.fn();
    const repository = { startWithCreditDebit } as unknown as CaptureRepository;
    const egressPolicy: EgressPolicy = {
      validate: jest.fn().mockResolvedValue(undefined),
    };
    const usersDirectory = {
      findName: jest.fn().mockResolvedValue('Maria Silva'),
    } as unknown as UsersDirectory;
    const mediaSessions = {
      open: openMediaSession,
    } as unknown as MediaSessions;
    const observability = {
      correlationId: jest.fn().mockReturnValue('correlacao-do-registro'),
    } as unknown as CaptureObservability;
    const service = new CaptureService(
      repository,
      egressPolicy,
      usersDirectory,
      mediaSessions,
      observability,
    );
    useCase = new StartCaptureUseCase(service);
  });

  it('responde 402 e não pede sessão de captura quando falta saldo', async () => {
    startWithCreditDebit.mockResolvedValue(null);

    const startWithoutCredits = useCase.execute(
      userWithoutCredits,
      captureRequest,
    );

    await expect(startWithoutCredits).rejects.toBeInstanceOf(HttpException);
    await expect(startWithoutCredits).rejects.toMatchObject({
      status: HttpStatus.PAYMENT_REQUIRED,
    });
    expect(startWithCreditDebit).toHaveBeenCalledTimes(1);
    expect(openMediaSession).not.toHaveBeenCalled();
  });
});
