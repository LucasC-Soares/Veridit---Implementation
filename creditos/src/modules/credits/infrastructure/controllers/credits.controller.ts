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
  CurrentUser,
  AuthenticatedUser,
} from '../../../access/infrastructure/decorators/current-user.decorator';
import {
  PurchaseCreditsDto,
  StartPurchasePaymentDto,
} from '../../application/dtos/credit.dto';
import { ListCreditPackagesUseCase } from '../../application/use-cases/list-credit-packages.use-case';
import { CreateCreditPurchaseUseCase } from '../../application/use-cases/create-credit-purchase.use-case';
import { GetCreditBalanceUseCase } from '../../application/use-cases/get-credit-balance.use-case';
import { StartPurchasePaymentUseCase } from '../../application/use-cases/start-purchase-payment.use-case';
import { GetCreditPurchaseUseCase } from '../../application/use-cases/get-credit-purchase.use-case';

@ApiTags('Créditos')
@Controller('credits')
export class CreditsController {
  constructor(
    private readonly listCreditPackagesUseCase: ListCreditPackagesUseCase,
    private readonly createCreditPurchaseUseCase: CreateCreditPurchaseUseCase,
    private readonly getCreditBalanceUseCase: GetCreditBalanceUseCase,
    private readonly startPurchasePaymentUseCase: StartPurchasePaymentUseCase,
    private readonly getCreditPurchaseUseCase: GetCreditPurchaseUseCase,
  ) {}

  @Get('packages')
  packages() {
    return this.listCreditPackagesUseCase.execute();
  }

  @Get('balance')
  @UseGuards(AccessTokenGuard)
  balance(@CurrentUser() user: AuthenticatedUser) {
    return this.getCreditBalanceUseCase.execute(user.id);
  }

  @Post('purchases')
  @UseGuards(AccessTokenGuard)
  purchase(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: PurchaseCreditsDto,
  ) {
    return this.createCreditPurchaseUseCase.execute(user.id, dto);
  }

  @Post('purchases/:id/payments')
  @UseGuards(AccessTokenGuard)
  startPayment(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseIntPipe) purchaseId: number,
    @Body() dto: StartPurchasePaymentDto,
  ) {
    return this.startPurchasePaymentUseCase.execute(user.id, purchaseId, dto);
  }

  @Get('purchases/:id')
  @UseGuards(AccessTokenGuard)
  findPurchase(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseIntPipe) purchaseId: number,
  ) {
    return this.getCreditPurchaseUseCase.execute(user.id, purchaseId);
  }
}
