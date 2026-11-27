import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  ACCESS_REPOSITORY,
  AccessRepository,
  UserProfile,
} from '../../domain/repositories/access.repository';
import { ApiResponse } from '../../../../shared/types';

@Injectable()
export class GetInternalUserUseCase {
  constructor(
    @Inject(ACCESS_REPOSITORY) private readonly repository: AccessRepository,
  ) {}

  async execute(id: number): Promise<ApiResponse<UserProfile>> {
    const profile = await this.repository.findProfileById(id);
    if (!profile) throw new NotFoundException('Usuário não encontrado.');

    return {
      success: true,
      data: profile,
      message: 'Usuário encontrado.',
    };
  }
}
