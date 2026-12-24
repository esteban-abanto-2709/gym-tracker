import { randomUUID } from 'node:crypto';
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/providers/prisma/prisma.service';

const stamp = Date.now();
const DAY = 24 * 60 * 60 * 1000;

type Agent = ReturnType<typeof request.agent>;
type Progress = {
  first: string | null;
  exercises: {
    exercise: { id: string; name: string };
    equipment: { id: string } | null;
    sessions: number;
    points: { value: number }[];
  }[];
};

describe('GET /progress (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let exerciseId: string;
  const userIds: string[] = [];
  const agents: Agent[] = [];
  const now = Date.now();

  const progress = async (agent: Agent, fromDaysAgo: number) => {
    const from = new Date(now - fromDaysAgo * DAY).toISOString();
    const to = new Date(now + DAY).toISOString();
    return (await agent.get(`/progress?from=${from}&to=${to}`).expect(200))
      .body as Progress;
  };

  const log = async (daysAgo: number, extra: Record<string, unknown>) => {
    await agents[0]
      .post('/workouts')
      .send({
        exerciseId,
        equipmentId: 'barra',
        sessionId: randomUUID(),
        performedAt: new Date(now - daysAgo * DAY).toISOString(),
        timeZone: 'America/Lima',
        ...extra,
      })
      .expect(201);
  };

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
    for (const n of [1, 2]) {
      const agent = request.agent(app.getHttpServer());
      const res = await agent
        .post('/auth/register')
        .send({
          email: `e2e-progress-${n}-${stamp}@test.local`,
          username: `e2eprogress${n}${stamp}`,
          password: 'e2e-password',
        })
        .expect(201);
      agents.push(agent);
      userIds.push((res.body as { id: string }).id);
    }
    await log(5, { weight: 60, reps: 10 });
    await log(3, { weight: 100, reps: 5, setType: 'WARMUP' });
    await log(1, { weight: 62.5, reps: 10 });
  });

  afterAll(async () => {
    await prisma.workout.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await app.close();
  });

  it('gives a point per session, without warmup, with the exercise name', async () => {
    const { first, exercises } = await progress(agents[0], 30);
    expect(exercises).toHaveLength(1);
    expect(exercises[0]).toMatchObject({
      exercise: { id: exerciseId, name: expect.any(String) as string },
      equipment: { id: 'barra' },
      sessions: 2,
    });
    expect(exercises[0].points.map((p) => p.value)).toEqual([80, 83.3]);
    expect(first).toBe(new Date(now - 5 * DAY).toISOString());
  });

  it('only looks at the range, but still says when it all started', async () => {
    const { first, exercises } = await progress(agents[0], 2);
    expect(exercises[0].points.map((p) => p.value)).toEqual([83.3]);
    expect(first).toBe(new Date(now - 5 * DAY).toISOString());
  });

  it("never shows another user's progress", async () => {
    expect(await progress(agents[1], 30)).toEqual({
      first: null,
      exercises: [],
    });
  });

  it('needs a valid range and an account', async () => {
    await agents[0].get('/progress').expect(400);
    await request(app.getHttpServer()).get('/progress').expect(401);
  });
});
