import { HttpStatus, NotFoundException } from '@nestjs/common';
import { ContentRecord } from '../../domain/entities/content-record.entity';
import {
  EgressPolicy,
  MediaRecordArtifacts,
  MediaSessions,
} from '../../domain/media-sessions.port';
import { CaptureRepository } from '../../domain/repositories/capture.repository';
import { UsersDirectory } from '../../domain/users-directory.port';
import { CaptureService } from '../capture.service';
import { GetCaptureDetailsUseCase } from './get-capture-details.use-case';

type CaptureObservability = ConstructorParameters<typeof CaptureService>[4];

describe('GetCaptureDetailsUseCase', () => {
  const recordOwnerId = 7;
  const otherUserId = 8;
  const requestedRecordId = 42;
  const recordOfOwner = new ContentRecord(
    requestedRecordId,
    recordOwnerId,
    'Publicação ofensiva',
    'https://example.com/publicacao',
  );

  let findRecordById: jest.Mock<Promise<ContentRecord | null>, [number]>;
  let listMediaArtifacts: jest.Mock<Promise<MediaRecordArtifacts>, [number]>;
  let useCase: GetCaptureDetailsUseCase;

  beforeEach(() => {
    findRecordById = jest.fn();
    listMediaArtifacts = jest.fn();
    const repository = {
      findById: findRecordById,
    } as unknown as CaptureRepository;
    const mediaSessions = {
      listArtifacts: listMediaArtifacts,
    } as unknown as MediaSessions;
    const service = new CaptureService(
      repository,
      {} as EgressPolicy,
      {} as UsersDirectory,
      mediaSessions,
      {} as CaptureObservability,
    );
    useCase = new GetCaptureDetailsUseCase(service);
  });

  it.each([
    ['pertence a outro usuário', recordOfOwner],
    ['não existe', null],
  ])(
    'responde 404 sem consultar os arquivos quando o registro %s',
    async (_scenario, storedRecord) => {
      findRecordById.mockResolvedValue(storedRecord);

      const detailsRequest = useCase.execute(otherUserId, requestedRecordId);

      await expect(detailsRequest).rejects.toBeInstanceOf(NotFoundException);
      await expect(detailsRequest).rejects.toMatchObject({
        status: HttpStatus.NOT_FOUND,
      });
      expect(listMediaArtifacts).not.toHaveBeenCalled();
    },
  );
});
