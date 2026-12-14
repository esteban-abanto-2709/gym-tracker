import { randomUUID } from 'node:crypto';
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/providers/prisma/prisma.service';

const stamp = Date.now();

type Agent = ReturnType<typeof request.agent>;

describe('Sets by client id (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let exerciseId: string;
  let owner: Agent;
  let other: Agent;
  const userIds: string[] = [];

  const register = async (n: number) => {
    const agent = request.agent(app.getHttpServer());
    const res = await agent
      .post('/auth/register')
      .send({
        email: `e2e-client-id-${n}-${stamp}@test.local`,
        username: `e2eclientid${n}${stamp}`,
        password: 'e2e-password',
      })
      .expect(201);
    userIds.push((res.body as { id: string }).id);
    return agent;
  };

  const path = (clientId: string) => `/workouts/client/${clientId}`;

  const newSet = () => ({
    exerciseId,
    reps: 8,
    weight: 40,
    sessionId: randomUUID(),
    performedAt: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
    timeZone: 'Europe/Madrid',
  });

  const saved = (clientId: string, userId = userIds[0]) =>
    prisma.workout.findMany({
      where: { userId, clientId },
      include: { session: true },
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
    prisma = app.get(PrismaService);
    exerciseId = (
      await prisma.exercise.findFirstOrThrow({ where: { createdById: null } })
    ).id;
    owner = await register(1);
    other = await register(2);
  });

  afterAll(async () => {
    await prisma.workout.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await app.close();
  });

  it('creates a missing set in its session, with the id of the route', async () => {
    const clientId = randomUUID();
    const set = newSet();
    await owner
      .put(path(clientId))
      .send({ ...set, clientId: randomUUID() })
      .expect(200);

    const [row] = await saved(clientId);
    expect(row).toMatchObject({
      weight: 40,
      reps: 8,
      createdAt: new Date(set.performedAt),
      session: { clientId: set.sessionId, timeZone: 'Europe/Madrid' },
    });
  });

  it('keeps one set when it is saved again, also at the same time', async () => {
    const clientId = randomUUID();
    const set = newSet();
    await Promise.all([
      owner.put(path(clientId)).send(set).expect(200),
      owner.put(path(clientId)).send(set).expect(200),
    ]);
    await owner.put(path(clientId)).send(set).expect(200);
    expect(await saved(clientId)).toHaveLength(1);
  });

  it('fixes a set logged with POST without moving its time or session', async () => {
    const clientId = randomUUID();
    const set = newSet();
    await owner
      .post('/workouts')
      .send({ ...set, clientId, opinion: 'heavy', setType: 'RAMP', step: 2 })
      .expect(201);
    const [before] = await saved(clientId);

    await owner
      .put(path(clientId))
      .send({
        ...newSet(),
        performedAt: new Date().toISOString(),
        weight: 42.5,
        reps: 6,
      })
      .expect(200);

    expect(await saved(clientId)).toEqual([
      { ...before, weight: 42.5, reps: 6, setType: 'WORKING', step: null },
    ]);
  });

  it('turns a set with weight and reps into a timed one', async () => {
    const clientId = randomUUID();
    const set = newSet();
    await owner.put(path(clientId)).send(set).expect(200);
    await owner
      .put(path(clientId))
      .send({ ...set, weight: null, reps: null, durationSec: 45 })
      .expect(200);
    expect((await saved(clientId))[0]).toMatchObject({
      weight: null,
      reps: null,
      durationSec: 45,
    });
  });

  it('deletes a set twice, removes its empty session and saves it again', async () => {
    const clientId = randomUUID();
    const set = newSet();
    const sessions = () =>
      prisma.session.count({
        where: { userId: userIds[0], clientId: set.sessionId },
      });
    await owner.put(path(clientId)).send(set).expect(200);
    expect(await sessions()).toBe(1);

    await owner.delete(path(clientId)).expect(200, { ok: true });
    await owner.delete(path(clientId)).expect(200, { ok: true });
    expect(await saved(clientId)).toEqual([]);
    expect(await sessions()).toBe(0);

    await owner.put(path(clientId)).send(set).expect(200);
    expect((await saved(clientId))[0]).toMatchObject({
      createdAt: new Date(set.performedAt),
      session: { clientId: set.sessionId },
    });
  });

  it("never touches another user's set", async () => {
    const clientId = randomUUID();
    const set = newSet();
    await owner.put(path(clientId)).send(set).expect(200);
    const before = await saved(clientId);

    await other.delete(path(clientId)).expect(200, { ok: true });
    await other
      .put(path(clientId))
      .send({ ...set, weight: 99 })
      .expect(200);

    expect(await saved(clientId)).toEqual(before);
    const [theirs] = await saved(clientId, userIds[1]);
    expect(theirs.weight).toBe(99);
    expect(theirs.sessionId).not.toBe(before[0].sessionId);
  });

  it('rejects an id that is not a UUID', async () => {
    await owner.put(path('nope')).send(newSet()).expect(400);
    await owner.delete(path('nope')).expect(400);
  });

  it.each(['post', 'put'] as const)(
    'rejects a set of a missing exercise on %s and saves nothing',
    async (method) => {
      const clientId = randomUUID();
      const set = { ...newSet(), exerciseId: randomUUID() };
      const url = method === 'post' ? '/workouts' : path(clientId);
      const res = await owner[method](url)
        .send({ ...set, clientId })
        .expect(400);

      expect(res.body).toMatchObject({ message: 'Exercise not found' });
      expect(await saved(clientId)).toEqual([]);
      expect(
        await prisma.session.count({ where: { clientId: set.sessionId } }),
      ).toBe(0);
    },
  );

  it.each([
    ['reps', { reps: 2147483648 }],
    ['durationSec', { weight: null, reps: null, durationSec: 2147483648 }],
    ['step', { setType: 'RAMP', step: 2147483648 }],
  ])(
    'rejects a set whose %s does not fit in the database',
    async (_, values) => {
      const clientId = randomUUID();
      await owner
        .put(path(clientId))
        .send({ ...newSet(), ...values })
        .expect(400);
      expect(await saved(clientId)).toEqual([]);
    },
  );

  it('saves a set of a missing equipment without equipment', async () => {
    const clientId = randomUUID();
    await owner
      .put(path(clientId))
      .send({ ...newSet(), equipmentId: randomUUID() })
      .expect(200);
    expect((await saved(clientId))[0].equipmentId).toBeNull();
  });

  it.each([
    ['exercise', 'exerciseId', 'Exercise not found'],
    ['equipment', 'equipmentId', 'Equipment not found'],
  ])(
    'rejects moving a set to a missing %s and changes nothing',
    async (_, field, message) => {
      const clientId = randomUUID();
      await owner
        .put(path(clientId))
        .send({ ...newSet(), equipmentId: 'barra' })
        .expect(200);
      const before = await saved(clientId);

      const res = await owner
        .patch(`/workouts/${before[0].id}`)
        .send({ reps: 5, [field]: randomUUID() })
        .expect(400);

      expect(res.body).toMatchObject({ message });
      expect(await saved(clientId)).toEqual(before);
    },
  );

  it('rejects fixing a set with reps that do not fit in the database', async () => {
    const clientId = randomUUID();
    await owner.put(path(clientId)).send(newSet()).expect(200);
    const before = await saved(clientId);
    await owner
      .patch(`/workouts/${before[0].id}`)
      .send({ reps: 2147483648 })
      .expect(400);
    expect(await saved(clientId)).toEqual(before);
  });
});
