import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';

const attempt = (app: INestApplication<App>, ip: string) =>
  request(app.getHttpServer())
    .post('/auth/login')
    .set('cf-connecting-ip', ip)
    .send({ email: 'nobody@test.local', password: 'wrong-password' });

describe('AuthController login throttling (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(() => {
    delete process.env.RATE_LIMIT_PER_MINUTE;
  });

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.use(cookieParser());
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('blocks the sixth attempt in a minute from the same client', async () => {
    for (let i = 0; i < 5; i++) {
      await attempt(app, '203.0.113.1').expect(401);
    }
    const res = await attempt(app, '203.0.113.1').expect(429);
    expect(res.body.message).toMatch(/Demasiados intentos/);
  });

  it('counts each client on its own', async () => {
    await attempt(app, '203.0.113.2').expect(401);
  });

  it('uses the configured limit', async () => {
    process.env.RATE_LIMIT_PER_MINUTE = '7';
    for (let i = 0; i < 7; i++) {
      await attempt(app, '203.0.113.3').expect(401);
    }
    await attempt(app, '203.0.113.3').expect(429);
  });

  it.each([
    ['empty', '', '203.0.113.10'],
    ['not a number', 'many', '203.0.113.11'],
    ['not an integer', '7.5', '203.0.113.12'],
    ['zero', '0', '203.0.113.13'],
    ['negative', '-7', '203.0.113.14'],
  ])('falls back to 5 when the limit is %s', async (_case, value, ip) => {
    process.env.RATE_LIMIT_PER_MINUTE = value;
    for (let i = 0; i < 5; i++) {
      await attempt(app, ip).expect(401);
    }
    await attempt(app, ip).expect(429);
  });
});
