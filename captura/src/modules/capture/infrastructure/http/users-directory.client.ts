import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiResponse } from '../../../../shared/types';
import { UsersDirectory } from '../../domain/users-directory.port';

const INTERNAL_TOKEN_HEADER = 'x-internal-token';
const RESPONSIBLE_NOT_FOUND_MESSAGE =
  'Não foi possível identificar o responsável pelo registro.';

interface InternalUser {
  name: string;
  email: string;
}

@Injectable()
export class UsersDirectoryClient implements UsersDirectory {
  private readonly accessServiceUrl: string;
  private readonly internalToken: string;

  constructor(config: ConfigService) {
    this.accessServiceUrl = config.getOrThrow<string>('ACCESS_SERVICE_URL');
    this.internalToken = config.getOrThrow<string>('INTERNAL_SERVICE_TOKEN');
  }

  async findName(userId: number): Promise<string> {
    const user = await this.findUser(userId);
    return user.name;
  }

  async findEmail(userId: number): Promise<string> {
    const user = await this.findUser(userId);
    return user.email;
  }

  private async findUser(userId: number): Promise<InternalUser> {
    const response = await this.requestUser(userId);
    if (!response?.ok) {
      throw new ServiceUnavailableException(RESPONSIBLE_NOT_FOUND_MESSAGE);
    }
    const body = (await response.json()) as ApiResponse<InternalUser>;
    return body.data;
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
