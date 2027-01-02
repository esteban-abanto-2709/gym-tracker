import { randomUUID } from 'node:crypto';
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/providers/prisma/prisma.service';

const stamp = Date.now();
const named = (length: number) => `E2E limits ${stamp} `.padEnd(length, 'x');
const times = <T>(count: number, value: T) =>
  Array.from({ length: count }, () => value);

describe('Input limits (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let agent: ReturnType<typeof request.agent>;
  let exerciseId: string;
  let userId: string;
  let routineId: string;
  let programId: string;
  let workoutId: string;

  const item = (blocks: unknown[] = [], position = 0) => ({
    exerciseId,
    position,
    blocks,
  });
  const items = (count: number) =>
    Array.from({ length: count }, (_, i) => item([], i));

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

    agent = request.agent(app.getHttpServer());
    const registered = await agent
      .post('/auth/register')
      .send({
        email: `e2e-limits-${stamp}@test.local`,
        username: `e2e${stamp}`,
        password: 'e2e-password',
      })
      .expect(201);
    userId = registered.body.id;
  });

  afterAll(async () => {
    await prisma.workout.deleteMany({ where: { userId } });
    await prisma.session.deleteMany({ where: { userId } });
    await prisma.routine.deleteMany({ where: { userId } });
    await prisma.program.deleteMany({ where: { userId } });
    await prisma.exercise.deleteMany({ where: { createdById: userId } });
    await prisma.user.delete({ where: { id: userId } });
    await app.close();
  });

  it('accepts everything exactly at its limit', async () => {
    const exercise = await agent
      .post('/exercises')
      .send({ name: named(100) })
      .expect(201);
    exerciseId = exercise.body.id;

    const fullItem = item([
      { kind: 'ramp', steps: times(20, { reps: 5 }) },
      ...times(19, { kind: 'reps', sets: 50 }),
    ]);
    const routine = await agent
      .post('/routines')
      .send({
        name: named(100),
        items: [fullItem, ...items(50).slice(1)],
      })
      .expect(201);
    routineId = routine.body.id;

    const program = await agent
      .post('/programs')
      .send({ name: named(100), routineIds: [routineId] })
      .expect(201);
    programId = program.body.id;

    const workout = await agent
      .post('/workouts')
      .send({ exerciseId, reps: 5, opinion: 'x'.repeat(500) })
      .expect(201);
    workoutId = workout.body.id;
  });

  it.each<[string, 'post' | 'patch', () => string, () => object]>([
    [
      'an exercise name',
      'post',
      () => '/exercises',
      () => ({ name: named(101) }),
    ],
    [
      'a new routine name',
      'post',
      () => '/routines',
      () => ({ name: named(101), items: items(1) }),
    ],
    [
      'an edited routine name',
      'patch',
      () => `/routines/${routineId}`,
      () => ({ name: named(101) }),
    ],
    [
      'the items of a new routine',
      'post',
      () => '/routines',
      () => ({ name: named(50), items: items(51) }),
    ],
    [
      'the items of an edited routine',
      'patch',
      () => `/routines/${routineId}`,
      () => ({ items: items(51) }),
    ],
    [
      'the blocks of an item',
      'patch',
      () => `/routines/${routineId}`,
      () => ({ items: [item(times(21, { kind: 'reps', sets: 1 }))] }),
    ],
    ...['weight_reps', 'reps', 'time', 'warmup'].map(
      (kind): [string, 'patch', () => string, () => object] => [
        `the sets of a ${kind} block`,
        'patch',
        () => `/routines/${routineId}`,
        () => ({ items: [item([{ kind, sets: 51 }])] }),
      ],
    ),
    [
      'the steps of a ramp',
      'patch',
      () => `/routines/${routineId}`,
      () => ({
        items: [item([{ kind: 'ramp', steps: times(21, { reps: 5 }) }])],
      }),
    ],
    [
      'a new program name',
      'post',
      () => '/programs',
      () => ({ name: named(101), routineIds: [] }),
    ],
    [
      'an edited program name',
      'patch',
      () => `/programs/${programId}`,
      () => ({ name: named(101) }),
    ],
    [
      'the routines of a new program',
      'post',
      () => '/programs',
      () => ({
        name: named(50),
        routineIds: Array.from({ length: 31 }, () => randomUUID()),
      }),
    ],
    [
      'the routines of an edited program',
      'patch',
      () => `/programs/${programId}`,
      () => ({ routineIds: Array.from({ length: 31 }, () => randomUUID()) }),
    ],
    [
      'the opinion of a new set',
      'post',
      () => '/workouts',
      () => ({ exerciseId, reps: 5, opinion: 'x'.repeat(501) }),
    ],
    [
      'the opinion of an edited set',
      'patch',
      () => `/workouts/${workoutId}`,
      () => ({ opinion: 'x'.repeat(501) }),
    ],
  ])('rejects %s over the limit', async (_label, method, url, body) => {
    const res = await agent[method](url()).send(body()).expect(400);
    expect(JSON.stringify(res.body.message)).toMatch(
      /shorter than or equal|no more than|must not be greater/,
    );
  });
});
