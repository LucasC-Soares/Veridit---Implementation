import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiResponse } from '../../../../shared/types';
import {
  RecordHolder,
  UsersDirectory,
} from '../../domain/users-directory.port';

const INTERNAL_TOKEN_HEADER = 'x-internal-token';
const HOLDER_NOT_FOUND_MESSAGE =
  'Não foi possível identificar o titular do registro.';

@Injectable()
export class UsersDirectoryClient implements UsersDirectory {
  private readonly accessServiceUrl: string;
  private readonly internalToken: string;

  constructor(config: ConfigService) {
    this.accessServiceUrl = config.getOrThrow<string>('ACCESS_SERVICE_URL');
    this.internalToken = config.getOrThrow<string>('INTERNAL_SERVICE_TOKEN');
  }

  async findHolder(userId: number): Promise<RecordHolder> {
    const response = await this.requestUser(userId);
    if (!response?.ok) {
      throw new ServiceUnavailableException(HOLDER_NOT_FOUND_MESSAGE);
    }
    const body = (await response.json()) as ApiResponse<RecordHolder>;
    return { name: body.data.name, cpf: body.data.cpf };
  }

  private async requestUser(userId: number): Promise<Response | null> {
    try {
      return await fetch(`${this.accessServiceUrl}/internal/users/${userId}`, {
        headers: { [INTERNAL_TOKEN_HEADER]: this.internalToken },
      });
    } catch {
      return null;
    }
  }
}
