import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { PrismaService } from './providers/prisma/prisma.service';

@Injectable()
export class AppService {
  private readonly logger = new Logger(AppService.name);

  constructor(private readonly prisma: PrismaService) {}

  async getHealthz() {
    const info = {
      version: process.env.GIT_SHA || 'dev',
      uptime: `${Math.floor(process.uptime())}s`,
      timestamp: new Date().toISOString(),
      service: 'GymTracker API',
    };
    try {
      await this.prisma.$executeRawUnsafe('SELECT 1');
    } catch (error) {
      this.logger.error('Database health check failed', error);
      throw new ServiceUnavailableException({
        status: 'error',
        ...info,
        database: {
          status: 'disconnected',
          error: 'Database unavailable',
        },
      });
    }
    return {
      status: 'ok',
      ...info,
      database: {
        status: 'connected',
        type: 'PostgreSQL',
      },
    };
  }
}
