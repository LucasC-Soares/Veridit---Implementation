import {
  Controller,
  Get,
  Param,
  ParseIntPipe,
  UseGuards,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { GetInternalUserUseCase } from '../../application/use-cases/get-internal-user.use-case';
import { InternalTokenGuard } from '../guards/internal-token.guard';

@ApiExcludeController()
@Controller('internal/users')
@UseGuards(InternalTokenGuard)
export class InternalUsersController {
  constructor(
    private readonly getInternalUserUseCase: GetInternalUserUseCase,
  ) {}

  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.getInternalUserUseCase.execute(id);
  }
}
