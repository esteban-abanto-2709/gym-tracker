import {
  estimatedStrength,
  progressByExercise,
  type ProgressSet,
} from './progress';

const set = (
  sessionId: string | null,
  at: string,
  values: Partial<ProgressSet> = {},
): ProgressSet => ({
  exerciseId: 'bench',
  equipmentId: 'barra',
  sessionId,
  weight: 60,
  reps: 10,
  durationSec: null,
  createdAt: new Date(at),
  ...values,
});

describe('estimatedStrength', () => {
  it('a single rep is worth its own weight and more reps are worth more', () => {
    expect(estimatedStrength(100, 1)).toBe(100);
    expect(estimatedStrength(60, 10)).toBe(80);
    expect(estimatedStrength(60, 8)).toBe(76);
  });
});

describe('progressByExercise', () => {
  it('without sets there is nothing', () => {
    expect(progressByExercise([])).toEqual([]);
  });

  it('gives one point per session with its best set, oldest first', () => {
    const [bench] = progressByExercise([
      set('b', '2026-10-04T10:00:00Z', { weight: 62.5, reps: 8 }),
      set('a', '2026-10-01T10:05:00Z', { reps: 10 }),
      set('a', '2026-10-01T10:00:00Z', { weight: 65, reps: 3 }),
    ]);
    expect(bench.sessions).toBe(2);
    expect(bench.points).toEqual([
      {
        at: new Date('2026-10-01T10:00:00Z'),
        value: 80,
        weight: 60,
        reps: 10,
      },
      {
        at: new Date('2026-10-04T10:00:00Z'),
        value: 79.2,
        weight: 62.5,
        reps: 8,
      },
    ]);
  });

  it('averages every set, not only the best ones', () => {
    const [bench] = progressByExercise([
      set('a', '2026-10-01T10:00:00Z', { weight: 60, reps: 10 }),
      set('a', '2026-10-01T10:05:00Z', { weight: 65, reps: 7 }),
    ]);
    expect(bench).toMatchObject({
      avgWeight: 62.5,
      avgReps: 8.5,
      avgDurationSec: null,
    });
  });

  it('keeps each equipment apart, the most recently used first', () => {
    const groups = progressByExercise([
      set('a', '2026-10-01T10:00:00Z', { equipmentId: 'maquina' }),
      set('b', '2026-10-04T10:00:00Z'),
      set('b', '2026-10-04T10:05:00Z', { equipmentId: null }),
    ]);
    expect(groups.map((g) => g.equipmentId)).toEqual([
      null,
      'barra',
      'maquina',
    ]);
  });

  it('measures reps without weight and seconds when timed', () => {
    const groups = progressByExercise([
      set('a', '2026-10-01T10:00:00Z', { weight: null, reps: 12 }),
      set('a', '2026-10-01T10:05:00Z', {
        exerciseId: 'plank',
        weight: null,
        reps: null,
        durationSec: 90,
      }),
      set('a', '2026-10-01T10:10:00Z', {
        exerciseId: 'dips',
        weight: 0,
        reps: 15,
      }),
    ]);
    expect(
      groups.map((g) => [g.exerciseId, g.measure, g.points[0].value]),
    ).toEqual([
      ['dips', 'reps', 15],
      ['plank', 'time', 90],
      ['bench', 'reps', 12],
    ]);
  });

  it('never mixes measures: it follows the latest one', () => {
    const [bench] = progressByExercise([
      set('a', '2026-10-01T10:00:00Z', { weight: null, reps: 20 }),
      set('b', '2026-10-04T10:00:00Z'),
    ]);
    expect(bench.measure).toBe('weight_reps');
    expect(bench.sessions).toBe(1);
  });

  it('leaves out sets without any result', () => {
    expect(
      progressByExercise([set('a', '2026-10-01T10:00:00Z', { reps: 0 })]),
    ).toEqual([]);
  });

  it('sets without a session are grouped by day', () => {
    const [bench] = progressByExercise([
      set(null, '2026-10-01T15:00:00Z'),
      set(null, '2026-10-01T16:00:00Z'),
      set(null, '2026-10-02T15:00:00Z'),
    ]);
    expect(bench.sessions).toBe(2);
  });
});
