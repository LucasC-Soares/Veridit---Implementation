import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { AccessTokenGuard } from '../../../access/infrastructure/guards/access-token.guard';
import {
  AuthenticatedUser,
  CurrentUser,
} from '../../../access/infrastructure/decorators/current-user.decorator';
import { CreateCaptureDto } from '../../application/dtos/capture.dto';
import { CaptureService } from '../../application/capture.service';
import { StartCaptureUseCase } from '../../application/use-cases/start-capture.use-case';

@ApiTags('Captura')
@Controller('captures')
@UseGuards(AccessTokenGuard)
export class CaptureController {
  constructor(
    private readonly captures: CaptureService,
    private readonly startCaptureUseCase: StartCaptureUseCase,
  ) {}

  @Post()
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateCaptureDto,
  ) {
    return this.startCaptureUseCase.execute(user.id, dto);
  }

  @Get()
  list(@CurrentUser() user: AuthenticatedUser) {
    return this.captures.list(user.id);
  }

  @Get(':id')
  get(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.captures.get(user.id, id);
  }
}
