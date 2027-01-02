import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerModule } from '@nestjs/throttler';
import type { Request } from 'express';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';

const DEFAULT_LIMIT_PER_MINUTE = 5;

const limitPerMinute = () => {
  const limit = Number(process.env.RATE_LIMIT_PER_MINUTE);
  return Number.isInteger(limit) && limit > 0
    ? limit
    : DEFAULT_LIMIT_PER_MINUTE;
};

@Module({
  imports: [
    JwtModule.register({
      secret: process.env.JWT_SECRET,
      signOptions: { expiresIn: '30d' },
    }),
    ThrottlerModule.forRoot({
      throttlers: [{ ttl: 60_000, limit: limitPerMinute }],
      getTracker: (req) => {
        const { headers, ip } = req as Request;
        return (headers['cf-connecting-ip'] as string) ?? ip ?? '';
      },
      errorMessage: 'Demasiados intentos. Espera un minuto y vuelve a probar.',
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService],
  exports: [JwtModule],
})
export class AuthModule {}
