import { Module } from '@nestjs/common';
import { AccessController } from './infrastructure/controllers/access.controller';
import { AccessService } from './application/services/access.service';
import { Argon2PasswordHasher } from './infrastructure/security/argon2-password.hasher';
import { AccessTokenGuard } from './infrastructure/guards/access-token.guard';
import { RegisterUseCase } from './application/use-cases/register.use-case';
import { LoginUseCase } from './application/use-cases/login.use-case';
import { LogoutUseCase } from './application/use-cases/logout.use-case';
import { ForgotPasswordUseCase } from './application/use-cases/forgot-password.use-case';
import { ResetPasswordUseCase } from './application/use-cases/reset-password.use-case';
import { ACCESS_REPOSITORY } from './domain/repositories/access.repository';
import { AccessRepositoryImpl } from './infrastructure/repositories/access.repository.impl';
import { RefreshSessionUseCase } from './application/use-cases/refresh-session.use-case';
import { RateLimitGuard } from '../../shared/infrastructure/guards/rate-limit.guard';
import { NotificationModule } from '../notification/notification.module';
import { InternalUsersController } from './infrastructure/controllers/internal-users.controller';
import { InternalTokenGuard } from './infrastructure/guards/internal-token.guard';
import { GetInternalUserUseCase } from './application/use-cases/get-internal-user.use-case';

@Module({
  imports: [NotificationModule],
  controllers: [AccessController, InternalUsersController],
  providers: [
    AccessService,
    { provide: ACCESS_REPOSITORY, useClass: AccessRepositoryImpl },
    {
      provide: 'PASSWORD_HASHER',
      useClass: Argon2PasswordHasher,
    },
    AccessTokenGuard,
    RegisterUseCase,
    LoginUseCase,
    LogoutUseCase,
    ForgotPasswordUseCase,
    ResetPasswordUseCase,
    RefreshSessionUseCase,
    RateLimitGuard,
    InternalTokenGuard,
    GetInternalUserUseCase,
  ],
  exports: [AccessTokenGuard],
})
export class AccessModule {}
