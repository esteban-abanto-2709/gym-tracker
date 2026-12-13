import {
  sheetByEquipment,
  type SheetContext,
  type SheetSet,
} from './training-sheet';

const context: SheetContext = {
  routineId: 'lower-a',
  target: { sets: 3, reps: 8, repsMax: 10 },
  tz: 'UTC',
  now: new Date('2026-10-20T12:00:00Z'),
};

const session = (
  date: string,
  reps: number[],
  overrides: Partial<SheetSet> = {},
): SheetSet[] =>
  reps.map((r, i) => ({
    weight: 60,
    reps: r,
    durationSec: null,
    routineId: 'lower-a',
    sessionId: `session-${date}`,
    equipmentId: 'barra',
    equipment: { name: 'Barra' },
    setType: 'WORKING',
    step: null,
    createdAt: new Date(`${date}T10:0${i}:00Z`),
    ...overrides,
  }));

const lastReps = (sets: SheetSet[], overrides: Partial<SheetContext> = {}) =>
  sheetByEquipment(sets, { ...context, ...overrides })[0].last.sets.map(
    (s) => s.reps,
  );

describe('sheetByEquipment', () => {
  it('without sets there is nothing', () => {
    expect(sheetByEquipment([], context)).toEqual([]);
  });

  it('returns the last time set by set, in the order it was done', () => {
    const [sheet] = sheetByEquipment(
      [
        ...session('2026-10-01', [8, 8, 8]),
        ...session('2026-10-04', [10, 9, 8]),
      ],
      context,
    );
    expect(sheet.last).toEqual({
      date: '2026-10-04',
      sets: [10, 9, 8].map((reps) => ({
        setType: 'WORKING',
        step: null,
        weight: 60,
        reps,
        durationSec: null,
      })),
    });
  });

  it('includes warmup and ramp, the ramp steps by number at the same time', () => {
    const at = new Date('2026-10-04T09:30:00Z');
    const [sheet] = sheetByEquipment(
      [
        ...session('2026-10-04', [10]),
        ...session('2026-10-04', [3], {
          setType: 'RAMP',
          step: 2,
          createdAt: at,
        }),
        ...session('2026-10-04', [5], {
          setType: 'RAMP',
          step: 1,
          createdAt: at,
        }),
        ...session('2026-10-04', [25], {
          setType: 'WARMUP',
          createdAt: new Date('2026-10-04T09:00:00Z'),
        }),
      ],
      context,
    );
    expect(sheet.last.sets.map((s) => [s.setType, s.step, s.reps])).toEqual([
      ['WARMUP', null, 25],
      ['RAMP', 1, 5],
      ['RAMP', 2, 3],
      ['WORKING', null, 10],
    ]);
    expect(sheet.sessions).toHaveLength(1);
    expect(sheet.sessions[0].sets).toHaveLength(1);
  });

  it('the same routine wins over a more recent one', () => {
    const sets = [
      ...session('2026-10-01', [10, 9, 8]),
      ...session('2026-10-04', [5, 5], { routineId: 'upper-a' }),
    ];
    expect(lastReps(sets)).toEqual([10, 9, 8]);
    expect(lastReps(sets, { routineId: undefined })).toEqual([5, 5]);
  });

  it('without working sets in the routine it takes the last ones of any other', () => {
    expect(
      lastReps([
        ...session('2026-10-01', [7, 6], { routineId: null }),
        ...session('2026-10-04', [25], { setType: 'WARMUP' }),
      ]),
    ).toEqual([7, 6]);
  });

  it('without any working set it takes the most recent session', () => {
    expect(
      lastReps([
        ...session('2026-10-01', [20], { setType: 'WARMUP' }),
        ...session('2026-10-04', [25], { setType: 'WARMUP', routineId: null }),
      ]),
    ).toEqual([25]);
  });

  it('sets without a session are grouped by local date', () => {
    const sets = [
      ...session('2026-10-04', [8], {
        sessionId: null,
        createdAt: new Date('2026-10-04T03:00:00Z'),
      }),
      ...session('2026-10-04', [10, 9], { sessionId: null }),
    ];
    expect(lastReps(sets)).toEqual([8, 10, 9]);
    expect(lastReps(sets, { tz: 'America/Lima' })).toEqual([10, 9]);
  });

  it('separates each equipment, the most recently used first', () => {
    const sheets = sheetByEquipment(
      [
        ...session('2026-10-01', [10, 10, 10]),
        ...session('2026-10-04', [10, 10, 10]),
        ...session('2026-10-07', [6, 5], {
          equipmentId: 'maquina',
          equipment: { name: 'Máquina' },
        }),
        ...session('2026-09-20', [12], { equipmentId: null, equipment: null }),
      ],
      context,
    );
    expect(
      sheets.map((s) => [
        s.equipmentId,
        s.streak,
        s.suggestion,
        s.sessions.length,
      ]),
    ).toEqual([
      ['maquina', 0, 'down', 1],
      ['barra', 2, 'up', 2],
      [null, 0, null, 1],
    ]);
  });

  it('the streak counts every routine', () => {
    const [sheet] = sheetByEquipment(
      [
        ...session('2026-10-01', [10, 10, 10]),
        ...session('2026-10-04', [10, 10, 10], { routineId: 'upper-a' }),
      ],
      context,
    );
    expect(sheet.streak).toBe(2);
  });

  it('without a target there is no streak or suggestion', () => {
    const [sheet] = sheetByEquipment(session('2026-10-04', [10, 10, 10]), {
      ...context,
      target: null,
    });
    expect(sheet).toMatchObject({ streak: null, suggestion: null });
  });

  it('returns at most 8 sessions but counts the whole streak', () => {
    const [sheet] = sheetByEquipment(
      Array.from({ length: 9 }, (_, i) =>
        session(`2026-10-0${i + 1}`, [10, 10, 10]),
      ).flat(),
      context,
    );
    expect(sheet.sessions).toHaveLength(8);
    expect(sheet.sessions[0].date).toBe('2026-10-09');
    expect(sheet.streak).toBe(9);
  });
});
