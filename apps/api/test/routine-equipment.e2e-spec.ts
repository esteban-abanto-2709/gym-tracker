import { randomUUID } from 'node:crypto';
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/providers/prisma/prisma.service';

const stamp = Date.now();

type Item = { exerciseId: string; equipmentId: string | null };

describe('Routine equipment (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let agent: ReturnType<typeof request.agent>;
  let userId: string;
  let exerciseIds: string[];
  let routineId: string;

  const equipmentOf = (body: unknown) =>
    (body as { items: Item[] }).items.map((item) => [
      item.exerciseId,
      item.equipmentId,
    ]);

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
        email: `e2e-equip-${stamp}@test.local`,
        username: `e2eequip${stamp}`,
        password: 'e2e-password',
      })
      .expect(201);
    userId = (registered.body as { id: string }).id;

    exerciseIds = (
      await prisma.exercise.findMany({
        where: { createdById: null },
        take: 2,
        orderBy: { slug: 'asc' },
      })
    ).map((e) => e.id);
  });

  afterAll(async () => {
    await prisma.routine.deleteMany({ where: { userId } });
    await prisma.user.delete({ where: { id: userId } });
    await app.close();
  });

  it('creates a routine with equipment and returns it when read', async () => {
    const created = await agent
      .post('/routines')
      .send({
        name: `E2E equipment ${stamp}`,
        items: [
          {
            exerciseId: exerciseIds[0],
            position: 0,
            equipmentId: 'barra',
            blocks: [],
          },
          { exerciseId: exerciseIds[1], position: 1, blocks: [] },
        ],
      })
      .expect(201);
    routineId = (created.body as { id: string }).id;

    const expected = [
      [exerciseIds[0], 'barra'],
      [exerciseIds[1], null],
    ];
    expect(equipmentOf(created.body)).toEqual(expected);
    const read = await agent.get(`/routines/${routineId}`).expect(200);
    expect(equipmentOf(read.body)).toEqual(expected);
    expect((read.body as { items: Item[] }).items[0]).not.toHaveProperty(
      'equipment',
    );
  });

  it('keeps the equipment when an edit does not send it', async () => {
    const updated = await agent
      .patch(`/routines/${routineId}`)
      .send({
        items: [
          { exerciseId: exerciseIds[1], position: 0, blocks: [] },
          { exerciseId: exerciseIds[0], position: 1, blocks: [] },
        ],
      })
      .expect(200);

    expect(equipmentOf(updated.body)).toEqual([
      [exerciseIds[1], null],
      [exerciseIds[0], 'barra'],
    ]);
  });

  it.each(['post', 'patch'] as const)(
    'rejects an unknown equipment with 400 on %s and changes nothing',
    async (method) => {
      const path = method === 'post' ? '/routines' : `/routines/${routineId}`;
      const name = `E2E unknown equipment ${stamp}`;
      await agent[method](path)
        .send({
          name,
          items: [
            {
              exerciseId: exerciseIds[0],
              position: 0,
              equipmentId: randomUUID(),
              blocks: [],
            },
          ],
        })
        .expect(400);

      expect(await prisma.routine.count({ where: { userId, name } })).toBe(0);
      const read = await agent.get(`/routines/${routineId}`).expect(200);
      expect(equipmentOf(read.body)).toEqual([
        [exerciseIds[1], null],
        [exerciseIds[0], 'barra'],
      ]);
    },
  );

  it('clears the equipment with an explicit null', async () => {
    await agent
      .patch(`/routines/${routineId}`)
      .send({
        items: [
          {
            exerciseId: exerciseIds[0],
            position: 0,
            equipmentId: null,
            blocks: [],
          },
        ],
      })
      .expect(200);

    const read = await agent.get(`/routines/${routineId}`).expect(200);
    expect(equipmentOf(read.body)).toEqual([[exerciseIds[0], null]]);
  });

  it.each(['post', 'patch'] as const)(
    'rejects a missing exercise with 400 on %s and changes nothing',
    async (method) => {
      const path = method === 'post' ? '/routines' : `/routines/${routineId}`;
      const name = `E2E missing exercise ${stamp}`;
      const before = await agent.get(`/routines/${routineId}`).expect(200);
      const res = await agent[method](path)
        .send({
          name,
          items: [
            { exerciseId: exerciseIds[0], position: 0, blocks: [] },
            { exerciseId: randomUUID(), position: 1, blocks: [] },
          ],
        })
        .expect(400);

      expect(res.body).toMatchObject({ message: 'Exercise not found' });
      expect(await prisma.routine.count({ where: { userId, name } })).toBe(0);
      const read = await agent.get(`/routines/${routineId}`).expect(200);
      expect(read.body).toEqual(before.body);
    },
  );

  it.each(['post', 'patch'] as const)(
    'saves the same exercise twice on %s',
    async (method) => {
      const path = method === 'post' ? '/routines' : `/routines/${routineId}`;
      const res = await agent[method](path)
        .send({
          name: `E2E repeated exercise ${method} ${stamp}`,
          items: [0, 1].map((position) => ({
            exerciseId: exerciseIds[0],
            position,
            blocks: [],
          })),
        })
        .expect(method === 'post' ? 201 : 200);

      expect(
        (res.body as { items: Item[] }).items.map((item) => item.exerciseId),
      ).toEqual([exerciseIds[0], exerciseIds[0]]);
    },
  );
});
