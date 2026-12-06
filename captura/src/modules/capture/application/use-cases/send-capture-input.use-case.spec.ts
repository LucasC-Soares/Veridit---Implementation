import { ConflictException, NotFoundException } from '@nestjs/common';
import { ContentRecord } from '../../domain/entities/content-record.entity';
import {
  CaptureInput,
  EgressPolicy,
  MediaSessionInput,
  MediaSessions,
} from '../../domain/media-sessions.port';
import { CaptureRepository } from '../../domain/repositories/capture.repository';
import { UsersDirectory } from '../../domain/users-directory.port';
import { CaptureService } from '../capture.service';
import { SendCaptureInputUseCase } from './send-capture-input.use-case';

type CaptureObservability = ConstructorParameters<typeof CaptureService>[4];

describe('SendCaptureInputUseCase', () => {
  const recordOwnerId = 7;
  const otherUserId = 8;
  const requestedRecordId = 42;
  const clickOnLoginButton: CaptureInput = { kind: 'click', x: 640, y: 380 };

  let findRecordById: jest.Mock<Promise<ContentRecord | null>, [number]>;
  let sendMediaInput: jest.Mock<
    Promise<MediaSessionInput>,
    [number, CaptureInput]
  >;
  let useCase: SendCaptureInputUseCase;

  const recordWithStatus = (status: ContentRecord['status']) => {
    const record = new ContentRecord(
      requestedRecordId,
      recordOwnerId,
      'Publicação ofensiva',
      'https://example.com/publicacao',
    );
    record.status = status;
    return record;
  };

  beforeEach(() => {
    findRecordById = jest.fn();
    sendMediaInput = jest.fn().mockResolvedValue({ isApplied: true });
    const repository = {
      findById: findRecordById,
    } as unknown as CaptureRepository;
    const mediaSessions = {
      sendInput: sendMediaInput,
    } as unknown as MediaSessions;
    const service = new CaptureService(
      repository,
      {} as EgressPolicy,
      {} as UsersDirectory,
      mediaSessions,
      {} as CaptureObservability,
    );
    useCase = new SendCaptureInputUseCase(service);
  });

  it('repassa a ação ao navegador de captura do registro em andamento', async () => {
    findRecordById.mockResolvedValue(recordWithStatus('IN_PROGRESS'));

    const response = await useCase.execute(
      recordOwnerId,
      requestedRecordId,
      clickOnLoginButton,
    );

    expect(response.success).toBe(true);
    expect(sendMediaInput).toHaveBeenCalledWith(
      requestedRecordId,
      clickOnLoginButton,
    );
  });

  it('responde 404 sem repassar a ação quando o registro pertence a outro usuário', async () => {
    findRecordById.mockResolvedValue(recordWithStatus('IN_PROGRESS'));

    const inputRequest = useCase.execute(
      otherUserId,
      requestedRecordId,
      clickOnLoginButton,
    );

    await expect(inputRequest).rejects.toBeInstanceOf(NotFoundException);
    expect(sendMediaInput).not.toHaveBeenCalled();
  });

  it('responde 409 sem repassar a ação quando a captura já foi encerrada', async () => {
    findRecordById.mockResolvedValue(recordWithStatus('COMPLETED'));

    const inputRequest = useCase.execute(
      recordOwnerId,
      requestedRecordId,
      clickOnLoginButton,
    );

    await expect(inputRequest).rejects.toBeInstanceOf(ConflictException);
    expect(sendMediaInput).not.toHaveBeenCalled();
  });
});
