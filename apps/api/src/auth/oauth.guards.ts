import {
  type ExecutionContext,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AuthGuard,
  type AuthGuardAuthenticateOptions,
} from '@nestjs/passport';
import type { Request } from 'express';
import { AppConfig } from '../config/configuration.js';

@Injectable()
export class GoogleAuthGuard extends AuthGuard('google') {
  constructor(private readonly config: ConfigService<AppConfig, true>) {
    super();
  }

  override canActivate(context: ExecutionContext) {
    if (!this.config.get('auth', { infer: true }).oauth.google) {
      throw new NotFoundException('Google sign in is disabled.');
    }
    return super.canActivate(context);
  }

  override getAuthenticateOptions(
    context: ExecutionContext,
  ): AuthGuardAuthenticateOptions | undefined {
    const req = context.switchToHttp().getRequest<Request>();
    if (req.query.platform === 'mobile') {
      return { state: 'mobile' };
    }
    return undefined;
  }
}
