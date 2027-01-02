import { randomUUID } from 'node:crypto';
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/providers/prisma/prisma.service';

const stamp = Date.now();
const MIN = 60 * 1000;
const DAY = 24 * 60 * MIN;

type Agent = ReturnType<typeof request.agent>;
type SessionRow = { id: string; startedAt: string; sets: number };
type Page = {
  sessions: SessionRow[];
  next: string | null;
  first: string | null;
  total: number | null;
};

describe('GET /sessions (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let exerciseId: string;
  let routineId: string;
  const users: { agent: Agent; id: string }[] = [];

  const register = async (n: number) => {
    const agent = request.agent(app.getHttpServer());
    const res = await agent
      .post('/auth/register')
      .send({
        email: `e2e-session-list-${n}-${stamp}@test.local`,
        username: `e2esessionlist${n}${stamp}`,
        password: 'e2e-password',
      })
      .expect(201);
    users.push({ agent, id: (res.body as { id: string }).id });
  };

  const logSession = async (
    agent: Agent,
    times: Date[],
    extra: Record<string, unknown> = {},
  ) => {
    const sessionId = randomUUID();
    for (const at of times) {
      await agent
        .post('/workouts')
        .send({
          exerciseId,
          reps: 10,
          weight: 60,
          sessionId,
          performedAt: at.toISOString(),
          timeZone: 'America/Lima',
          ...extra,
        })
        .expect(201);
    }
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
    await register(1);
    await register(2);
    await register(3);

    const now = Date.now();
    for (const daysAgo of [3, 2, 1]) {
      const start = now - daysAgo * DAY;
      await logSession(users[0].agent, [
        new Date(start),
        new Date(start + 10 * MIN),
      ]);
    }

    const routine = await users[2].agent
      .post('/routines')
      .send({
        name: `E2E streak ${stamp}`,
        items: [
          {
            exerciseId,
            position: 0,
            blocks: [{ kind: 'weight_reps', sets: 3, reps: 8, repsMax: 10 }],
          },
        ],
      })
      .expect(201);
    routineId = (routine.body as { id: string }).id;
  });

  afterAll(async () => {
    const ids = users.map((u) => u.id);
    await prisma.workout.deleteMany({ where: { userId: { in: ids } } });
    await prisma.routineItem.deleteMany({
      where: { routine: { userId: { in: ids } } },
    });
    await prisma.routine.deleteMany({ where: { userId: { in: ids } } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
    await app.close();
  });

  it('pages through the sessions, newest first', async () => {
    const first = (await users[0].agent.get('/sessions?limit=2').expect(200))
      .body as Page;
    expect(first.sessions).toHaveLength(2);
    expect(first.sessions.map((s) => s.sets)).toEqual([2, 2]);
    expect(first.next).toBe(first.sessions[1].startedAt);

    const second = (
      await users[0].agent
        .get(`/sessions?limit=2&before=${encodeURIComponent(first.next!)}`)
        .expect(200)
    ).body as Page;
    expect(second.sessions).toHaveLength(1);
    expect(second.next).toBeNull();
    expect(first.first).toBe(second.sessions[0].startedAt);
    expect(second.first).toBeNull();
    expect([first.total, second.total]).toEqual([3, null]);
    expect(new Date(second.sessions[0].startedAt).getTime()).toBeLessThan(
      new Date(first.sessions[1].startedAt).getTime(),
    );
  });

  it('returns one session with its sets', async () => {
    const page = (await users[0].agent.get('/sessions').expect(200))
      .body as Page;
    const res = await users[0].agent
      .get(`/sessions/${page.sessions[0].id}`)
      .expect(200);
    const body = res.body as {
      timeZone: string;
      sets: { exercise: { name: string } }[];
    };
    expect(body.timeZone).toBe('America/Lima');
    expect(body.sets).toHaveLength(2);
    expect(typeof body.sets[0].exercise.name).toBe('string');
  });

  it('a session of another user is not found', async () => {
    const page = (await users[0].agent.get('/sessions').expect(200))
      .body as Page;
    await users[1].agent.get(`/sessions/${page.sessions[0].id}`).expect(404);
    const theirs = (await users[1].agent.get('/sessions').expect(200))
      .body as Page;
    expect(theirs.sessions).toHaveLength(0);
    expect(theirs.first).toBeNull();
    expect(theirs.total).toBe(0);
  });

  describe('by exercise', () => {
    type ExercisePage = {
      sessions: {
        id: string;
        startedAt: string;
        sets: { exerciseId: string; exercise: { name: string } }[];
      }[];
      next: string | null;
    };
    let otherId: string;

    beforeAll(async () => {
      otherId = (
        await prisma.exercise.findFirstOrThrow({
          where: { createdById: null, id: { not: exerciseId } },
        })
      ).id;
      await register(4);
      await register(5);
      const now = Date.now();
      for (const daysAgo of [3, 2, 1]) {
        const start = now - daysAgo * DAY;
        const sessionId = randomUUID();
        await logSession(users[3].agent, [new Date(start)], { sessionId });
        if (daysAgo !== 2) {
          await logSession(
            users[3].agent,
            [new Date(start + 5 * MIN), new Date(start + 9 * MIN)],
            { sessionId, exerciseId: otherId, setType: 'WARMUP' },
          );
        }
      }
      await logSession(users[4].agent, [new Date(now - DAY)], {
        exerciseId: otherId,
      });
    });

    it('pages through its sessions with only its sets, newest first', async () => {
      const url = `/sessions/exercises/${otherId}?limit=1`;
      const first = (await users[3].agent.get(url).expect(200))
        .body as ExercisePage;
      const second = (
        await users[3].agent
          .get(`${url}&before=${encodeURIComponent(first.next!)}`)
          .expect(200)
      ).body as ExercisePage;
      const sessions = [...first.sessions, ...second.sessions];

      expect(sessions).toHaveLength(2);
      expect(second.next).toBeNull();
      expect(
        Date.parse(sessions[0].startedAt) - Date.parse(sessions[1].startedAt),
      ).toBe(2 * DAY);
      for (const { sets } of sessions) {
        expect(sets.map((set) => set.exerciseId)).toEqual([otherId, otherId]);
        expect(typeof sets[0].exercise.name).toBe('string');
      }
    });

    it('lists the exercises the user has logged', async () => {
      const mine = await users[3].agent.get('/sessions/exercises').expect(200);
      expect([...(mine.body as string[])].sort()).toEqual(
        [exerciseId, otherId].sort(),
      );
      const theirs = await users[4].agent
        .get('/sessions/exercises')
        .expect(200);
      expect(theirs.body).toEqual([otherId]);
    });

    it("never shows another user's sets", async () => {
      const theirs = (
        await users[4].agent.get(`/sessions/exercises/${otherId}`).expect(200)
      ).body as ExercisePage;
      expect(theirs.sessions).toHaveLength(1);
      const none = (
        await users[4].agent
          .get(`/sessions/exercises/${exerciseId}`)
          .expect(200)
      ).body as ExercisePage;
      expect(none).toEqual({ sessions: [], next: null });
    });

    it('rejects an exercise id that is not a UUID', async () => {
      await users[3].agent.get('/sessions/exercises/nope').expect(400);
    });
  });

  it('rejects a page size out of range', async () => {
    await users[0].agent.get('/sessions?limit=500').expect(400);
  });

  it('a routine session that crosses midnight counts once in the streak', async () => {
    const todayUtc = new Date();
    todayUtc.setUTCHours(0, 0, 0, 0);
    const elevenPmLima = todayUtc.getTime() - 20 * 60 * MIN;
    const earlier = elevenPmLima - 3 * DAY;
    await logSession(
      users[2].agent,
      [0, 5, 10].map((m) => new Date(earlier + m * MIN)),
      { routineId },
    );
    await logSession(
      users[2].agent,
      [0, 40, 80].map((m) => new Date(elevenPmLima + m * MIN)),
      { routineId },
    );

    const res = await users[2].agent
      .get(`/routines/${routineId}/sheet?tz=America/Lima`)
      .expect(200);
    const { items } = res.body as {
      items: { byEquipment: { streak: number; sessions: unknown[] }[] }[];
    };
    const [sheet] = items[0].byEquipment;
    expect(sheet.sessions).toHaveLength(2);
    expect(sheet.streak).toBe(2);
  });
});
