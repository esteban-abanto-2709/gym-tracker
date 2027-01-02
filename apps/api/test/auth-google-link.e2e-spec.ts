import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import type { App } from 'supertest/types';
import type { OAuth2Client } from 'google-auth-library';
import { AppModule } from '../src/app.module';
import { AuthService } from '../src/modules/auth/auth.service';
import { PrismaService } from '../src/providers/prisma/prisma.service';

const stamp = Date.now();
const email = `e2e-google-${stamp}@test.local`;
const password = 'e2e-password';

describe('AuthController google linking (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let userId: string;
  let squatterCookie: string;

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
    prisma = app.get(PrismaService);

    const googleClient: OAuth2Client = app.get(AuthService)['googleClient'];
    jest.spyOn(googleClient, 'verifyIdToken').mockResolvedValue({
      getPayload: () => ({
        sub: `google-${stamp}`,
        email,
        email_verified: true,
        name: 'Google Owner',
      }),
    } as never);

    const res = await request(app.getHttpServer())
      .post('/auth/register')
      .send({ email, username: `e2egoogle${stamp}`, password })
      .expect(201);
    userId = res.body.id;
    squatterCookie = res.get('Set-Cookie')![0].split(';')[0];
  });

  afterAll(async () => {
    await prisma.user.delete({ where: { id: userId } });
    await app.close();
  });

  it('never skips the audience check when the client id is not set', async () => {
    const value = process.env.GOOGLE_CLIENT_ID;
    delete process.env.GOOGLE_CLIENT_ID;
    const googleClient: OAuth2Client = app.get(AuthService)['googleClient'];
    const verify = jest
      .spyOn(googleClient, 'verifyIdToken')
      .mockRejectedValueOnce(new Error('Wrong recipient') as never);

    await request(app.getHttpServer())
      .post('/auth/google')
      .send({ credential: 'fake' });

    expect(verify).toHaveBeenLastCalledWith({
      idToken: 'fake',
      audience: '',
    });
    if (value !== undefined) process.env.GOOGLE_CLIENT_ID = value;
  });

  it('gives the account to the Google owner and locks out the password', async () => {
    const res = await request(app.getHttpServer())
      .post('/auth/google')
      .send({ credential: 'fake' })
      .expect(201);
    expect(res.body.id).toBe(userId);
    expect(res.body.hasPassword).toBe(false);
    expect(res.body.isNew).toBeUndefined();
    const ownerCookie = res.get('Set-Cookie')![0].split(';')[0];

    await request(app.getHttpServer())
      .get('/auth/me')
      .set('Cookie', ownerCookie)
      .expect(200);
    await request(app.getHttpServer())
      .get('/auth/me')
      .set('Cookie', squatterCookie)
      .expect(401);
    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email, password })
      .expect(401);
  });

  it('creates a new Google account in the language the device signed up with', async () => {
    const googleClient: OAuth2Client = app.get(AuthService)['googleClient'];
    jest.spyOn(googleClient, 'verifyIdToken').mockResolvedValueOnce({
      getPayload: () => ({
        sub: `google-new-${stamp}`,
        email: `e2e-google-new-${stamp}@test.local`,
        email_verified: true,
        name: 'Google Newcomer',
      }),
    } as never);

    const res = await request(app.getHttpServer())
      .post('/auth/google')
      .send({ credential: 'fake', locale: 'es' })
      .expect(201);
    try {
      expect(res.body.interfaceLocale).toBe('es');
      expect(res.body.exerciseLocale).toBe('es');
      expect(res.body.isNew).toBe(true);
    } finally {
      await prisma.user.delete({ where: { id: res.body.id } });
    }
  });

  it('keeps the session when an already linked account logs in again', async () => {
    const first = await request(app.getHttpServer())
      .post('/auth/google')
      .send({ credential: 'fake' })
      .expect(201);
    const firstCookie = first.get('Set-Cookie')![0].split(';')[0];

    await request(app.getHttpServer())
      .post('/auth/google')
      .send({ credential: 'fake' })
      .expect(201);

    await request(app.getHttpServer())
      .get('/auth/me')
      .set('Cookie', firstCookie)
      .expect(200);
  });
});
