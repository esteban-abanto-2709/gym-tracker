import { Injectable } from '@nestjs/common';
import { SetType } from '@prisma/client';
import { PrismaService } from '@/providers/prisma/prisma.service';
import { progressByExercise } from './progress';

@Injectable()
export class ProgressService {
  constructor(private readonly prisma: PrismaService) {}

  async find(userId: string, from: string, to: string) {
    const working = { userId, setType: SetType.WORKING };
    const [first, sets] = await Promise.all([
      this.prisma.workout.findFirst({
        where: working,
        orderBy: { createdAt: 'asc' },
        select: { createdAt: true },
      }),
      this.prisma.workout.findMany({
        where: {
          ...working,
          createdAt: { gte: new Date(from), lt: new Date(to) },
        },
        select: {
          exerciseId: true,
          equipmentId: true,
          sessionId: true,
          weight: true,
          reps: true,
          durationSec: true,
          createdAt: true,
        },
      }),
    ]);
    const groups = progressByExercise(sets);
    const [exercises, equipment] = await Promise.all([
      this.prisma.exercise.findMany({
        where: { id: { in: groups.map((group) => group.exerciseId) } },
        select: { id: true, slug: true, names: true },
      }),
      this.prisma.equipment.findMany({ select: { id: true, name: true } }),
    ]);
    const exerciseById = new Map(exercises.map((e) => [e.id, e]));
    const equipmentById = new Map(equipment.map((e) => [e.id, e]));

    return {
      first: first?.createdAt ?? null,
      exercises: groups.map(({ exerciseId, equipmentId, ...progress }) => ({
        exercise: exerciseById.get(exerciseId),
        equipment: equipmentById.get(equipmentId ?? '') ?? null,
        ...progress,
      })),
    };
  }
}
