import { randomUUID } from 'node:crypto';
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/providers/prisma/prisma.service';
import type { TrainingSheet } from '../src/modules/workouts/training-sheet';

const stamp = Date.now();
const MIN = 60 * 1000;
const DAY = 24 * 60 * MIN;

type Agent = ReturnType<typeof request.agent>;
type RoutineSheet = {
  routineId: string;
  items: (TrainingSheet & { position: number })[];
};

describe('Training sheet (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let owner: Agent;
  let other: Agent;
  const userIds: string[] = [];
  let squat: string;
  let press: string;
  let curl: string;
  let unused: string;
  let routineA: string;
  let routineB: string;
  const ongoing = randomUUID();

  const register = async (n: number) => {
    const agent = request.agent(app.getHttpServer());
    const res = await agent
      .post('/auth/register')
      .send({
        email: `e2e-sheet-${n}-${stamp}@test.local`,
        username: `e2esheet${n}${stamp}`,
        password: 'e2e-password',
      })
      .expect(201);
    userIds.push((res.body as { id: string }).id);
    return agent;
  };

  const createRoutine = async (name: string, items: object[]) => {
    const res = await owner
      .post('/routines')
      .send({
        name: `${name} ${stamp}`,
        items: items.map((item, position) => ({ ...item, position })),
      })
      .expect(201);
    return (res.body as { id: string }).id;
  };

  const log = async (
    agent: Agent,
    daysAgo: number,
    reps: number[],
    set: Record<string, unknown>,
    sessionId: string = randomUUID(),
  ) => {
    const start = Date.now() - daysAgo * DAY - 60 * MIN;
    for (const [i, r] of reps.entries()) {
      await agent
        .post('/workouts')
        .send({
          weight: 60,
          equipmentId: 'barra',
          ...set,
          reps: r,
          sessionId,
          performedAt: new Date(start + i * MIN).toISOString(),
          timeZone: 'America/Lima',
        })
        .expect(201);
    }
  };

  const routineSheet = async (id: string, query = '') =>
    (
      await owner
        .get(`/routines/${id}/sheet?tz=America/Lima${query}`)
        .expect(200)
    ).body as RoutineSheet;

  const exerciseSheet = async (exerciseId: string, query = '') =>
    (
      await owner
        .get(`/workouts/sheet?exerciseId=${exerciseId}${query}`)
        .expect(200)
    ).body as TrainingSheet;

  const lastReps = (sheet: TrainingSheet, equipmentId: string | null) =>
    sheet.byEquipment
      .find((e) => e.equipmentId === equipmentId)
      ?.last.sets.map((s) => s.reps);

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

    owner = await register(1);
    other = await register(2);
    [squat, press, curl, unused] = (
      await prisma.exercise.findMany({
        where: { createdById: null },
        orderBy: { slug: 'asc' },
        take: 4,
      })
    ).map((exercise) => exercise.id);

    const working = { kind: 'weight_reps', sets: 3, reps: 8, repsMax: 10 };
    routineA = await createRoutine('E2E sheet A', [
      { exerciseId: squat, blocks: [working] },
      { exerciseId: press, equipmentId: 'mancuerna', blocks: [working] },
      { exerciseId: curl, blocks: [] },
      { exerciseId: squat, blocks: [] },
      { exerciseId: unused, blocks: [working] },
    ]);
    routineB = await createRoutine('E2E sheet B', [
      { exerciseId: squat, blocks: [working] },
    ]);

    await log(owner, 5, [10, 9, 8], { exerciseId: squat, routineId: routineA });
    await log(owner, 3, [6, 6], { exerciseId: squat, routineId: routineB });
    await log(owner, 4, [10, 10, 10], {
      exerciseId: press,
      routineId: routineA,
      equipmentId: 'mancuerna',
      weight: 20,
    });
    await log(owner, 2, [7], { exerciseId: press, routineId: routineA });
    await log(owner, 2, [12, 11], { exerciseId: curl, routineId: routineB });
    await log(
      owner,
      0,
      [3],
      { exerciseId: squat, routineId: routineA },
      ongoing,
    );
    await log(other, 1, [1, 1], { exerciseId: squat });
    await log(other, 1, [1, 1], { exerciseId: unused });
  });

  afterAll(async () => {
    await prisma.workout.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.routineItem.deleteMany({
      where: { routine: { userId: { in: userIds } } },
    });
    await prisma.routine.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await app.close();
  });

  it('after 10, 9, 8 the sheet brings 10, 9, 8, over a later session of another routine', async () => {
    const { routineId, items } = await routineSheet(
      routineA,
      `&sessionId=${ongoing}`,
    );
    expect(routineId).toBe(routineA);
    expect(lastReps(items[0], 'barra')).toEqual([10, 9, 8]);
    expect(items[0].byEquipment[0].last.sets[0]).toEqual({
      setType: 'WORKING',
      step: null,
      weight: 60,
      reps: 10,
      durationSec: null,
    });
  });

  it('keeps the order of the routine, a repeated exercise once per item', async () => {
    const { items } = await routineSheet(routineA, `&sessionId=${ongoing}`);
    expect(items.map((i) => [i.position, i.exerciseId])).toEqual([
      [0, squat],
      [1, press],
      [2, curl],
      [3, squat],
      [4, unused],
    ]);
    expect(lastReps(items[3], 'barra')).toEqual([10, 9, 8]);
    expect(items[0].byEquipment[0].streak).toBe(0);
    expect(items[3].byEquipment[0].streak).toBeNull();
  });

  it('without history in the routine it takes the last time of another one', async () => {
    const { items } = await routineSheet(routineA);
    expect(lastReps(items[2], 'barra')).toEqual([12, 11]);
  });

  it('keeps each equipment apart and prefers the one of the routine', async () => {
    const { items } = await routineSheet(routineA);
    expect(items[1].equipmentId).toBe('mancuerna');
    expect(items[1].byEquipment.map((e) => e.equipmentId)).toEqual([
      'barra',
      'mancuerna',
    ]);
    expect(lastReps(items[1], 'barra')).toEqual([7]);
    expect(lastReps(items[1], 'mancuerna')).toEqual([10, 10, 10]);
    expect(items[1].byEquipment[1]).toMatchObject({
      streak: 1,
      suggestion: 'up',
    });
    expect((await exerciseSheet(press)).equipmentId).toBe('barra');
  });

  it('sessionId leaves out the session in progress', async () => {
    const withIt = await routineSheet(routineA);
    expect(lastReps(withIt.items[0], 'barra')).toEqual([3]);
    const without = await routineSheet(routineA, `&sessionId=${ongoing}`);
    expect(without.items[0].byEquipment[0].sessions).toHaveLength(2);
    expect(
      lastReps(await exerciseSheet(squat, `&sessionId=${ongoing}`), 'barra'),
    ).toEqual([6, 6]);
  });

  it('a set without a session stays when a session is left out', async () => {
    const set = await prisma.workout.create({
      data: {
        userId: userIds[0],
        exerciseId: curl,
        reps: 15,
        opinion: '',
        createdAt: new Date(Date.now() - 6 * DAY),
      },
    });
    const sheet = await exerciseSheet(curl, `&sessionId=${ongoing}`);
    await prisma.workout.delete({ where: { id: set.id } });
    expect(lastReps(sheet, null)).toEqual([15]);
  });

  it('never shows the routine or the sets of another user', async () => {
    await other.get(`/routines/${routineA}/sheet`).expect(404);
    await owner.get(`/routines/${randomUUID()}/sheet`).expect(404);
    const { items } = await routineSheet(routineA);
    expect(items[4]).toEqual({
      position: 4,
      exerciseId: unused,
      equipmentId: null,
      byEquipment: [],
    });
    expect(await exerciseSheet(unused)).toEqual({
      exerciseId: unused,
      equipmentId: null,
      byEquipment: [],
    });
  });

  it('requires a valid exercise id', async () => {
    await owner.get('/workouts/sheet').expect(400);
    await owner.get('/workouts/sheet?exerciseId=abc').expect(400);
    const missing = randomUUID();
    expect(await exerciseSheet(missing)).toEqual({
      exerciseId: missing,
      equipmentId: null,
      byEquipment: [],
    });
  });

  it('ignores an invalid time zone', async () => {
    await owner
      .get(`/workouts/sheet?exerciseId=${squat}&tz=Mars/Olympus`)
      .expect(200);
    await owner.get(`/routines/${routineA}/sheet?tz=Mars/Olympus`).expect(200);
  });
});
