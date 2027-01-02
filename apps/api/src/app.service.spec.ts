import { Logger, ServiceUnavailableException } from '@nestjs/common';
import { AppService } from './app.service';
import { PrismaService } from './providers/prisma/prisma.service';

const setup = (query: jest.Mock) =>
  new AppService({ $executeRawUnsafe: query } as unknown as PrismaService);

describe('AppService health check', () => {
  const sha = process.env.GIT_SHA;
  afterEach(() => {
    if (sha === undefined) delete process.env.GIT_SHA;
    else process.env.GIT_SHA = sha;
    jest.restoreAllMocks();
  });

  it('reports the deployed commit', async () => {
    process.env.GIT_SHA = 'abc123';
    const health = await setup(jest.fn().mockResolvedValue(1)).getHealthz();
    expect(health).toMatchObject({ status: 'ok', version: 'abc123' });
  });

  it('logs the database error and never returns it', async () => {
    const failure = new Error('connect ECONNREFUSED 10.0.0.5:5432');
    const log = jest.spyOn(Logger.prototype, 'error').mockImplementation();

    const error = await setup(jest.fn().mockRejectedValue(failure))
      .getHealthz()
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ServiceUnavailableException);
    const body = JSON.stringify(
      (error as ServiceUnavailableException).getResponse(),
    );
    expect(body).toContain('Database unavailable');
    expect(body).not.toContain('10.0.0.5');
    expect(log).toHaveBeenCalledWith(expect.any(String), failure);
  });
});
