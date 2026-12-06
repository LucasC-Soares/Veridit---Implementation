import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, timingSafeEqual } from 'node:crypto';

const INTERNAL_TOKEN_HEADER = 'x-internal-token';

@Injectable()
export class InternalTokenGuard implements CanActivate {
  private readonly expectedTokenDigest: Buffer;

  constructor(config: ConfigService) {
    this.expectedTokenDigest = this.digest(
      config.getOrThrow<string>('INTERNAL_SERVICE_TOKEN'),
    );
  }

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<{
      headers: Record<string, string | string[] | undefined>;
    }>();
    const receivedToken = request.headers[INTERNAL_TOKEN_HEADER];
    if (typeof receivedToken !== 'string' || !this.isValid(receivedToken)) {
      throw new UnauthorizedException('Token interno inválido.');
    }
    return true;
  }

  private isValid(receivedToken: string): boolean {
    return timingSafeEqual(
      this.digest(receivedToken),
      this.expectedTokenDigest,
    );
  }

  private digest(token: string): Buffer {
    return createHash('sha256').update(token).digest();
  }
}
