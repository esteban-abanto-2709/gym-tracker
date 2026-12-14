import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { withUniqueName } from '@/common/unique-name';
import { PrismaService } from '@/providers/prisma/prisma.service';
import { WorkoutsService } from '../workouts/workouts.service';
import { CreateRoutineDto, RoutineItemDto } from './dto/create-routine.dto';
import { UpdateRoutineDto } from './dto/update-routine.dto';
import { normalizeBlock } from './blocks';

export const itemsInclude = {
  items: {
    include: { exercise: { include: { names: true } } },
    orderBy: { position: 'asc' as const },
  },
};

function keepEquipment(
  items: RoutineItemDto[],
  stored: { exerciseId: string; equipmentId: string | null }[],
): RoutineItemDto[] {
  const pending = [...stored];
  return [...items]
    .sort((a, b) => a.position - b.position)
    .map((item) => {
      const index = pending.findIndex((s) => s.exerciseId === item.exerciseId);
      const [previous] = index === -1 ? [] : pending.splice(index, 1);
      return item.equipmentId === undefined
        ? { ...item, equipmentId: previous?.equipmentId }
        : item;
    });
}

@Injectable()
export class RoutinesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly workouts: WorkoutsService,
  ) {}

  async create(userId: string, createRoutineDto: CreateRoutineDto) {
    await this.assertExercisesExist(createRoutineDto.items);
    await this.assertEquipmentExists(createRoutineDto.items);

    return withUniqueName(
      () =>
        this.prisma.routine.create({
          data: {
            userId,
            name: createRoutineDto.name,
            items: { create: this.mapItems(createRoutineDto.items) },
          },
          include: itemsInclude,
        }),
      'Routine name already exists',
    );
  }

  async findAll(userId: string) {
    return this.prisma.routine.findMany({
      where: { userId },
      include: itemsInclude,
      orderBy: { name: 'asc' },
    });
  }

  async findOne(id: string, userId: string) {
    const routine = await this.prisma.routine.findFirst({
      where: { id, userId },
      include: itemsInclude,
    });

    if (!routine) {
      throw new NotFoundException(`Routine ${id} not found`);
    }

    return routine;
  }

  async getSheet(id: string, userId: string, tz?: string, sessionId?: string) {
    const { items } = await this.findOne(id, userId);
    const sheets = await this.workouts.getSheets(userId, items, {
      routineId: id,
      tz,
      sessionId,
    });
    return {
      routineId: id,
      items: sheets.map((sheet, i) => ({
        ...sheet,
        position: items[i].position,
      })),
    };
  }

  async update(id: string, userId: string, updateRoutineDto: UpdateRoutineDto) {
    await this.findOne(id, userId);
    await this.assertExercisesExist(updateRoutineDto.items ?? []);
    await this.assertEquipmentExists(updateRoutineDto.items ?? []);

    return withUniqueName(
      () =>
        this.prisma.$transaction(async (tx) => {
          if (updateRoutineDto.items) {
            const stored = await tx.routineItem.findMany({
              where: { routineId: id },
              orderBy: { position: 'asc' },
              select: { exerciseId: true, equipmentId: true },
            });
            const items = keepEquipment(updateRoutineDto.items, stored);
            await tx.routineItem.deleteMany({ where: { routineId: id } });
            await tx.routineItem.createMany({
              data: this.mapItems(items).map((item) => ({
                ...item,
                routineId: id,
              })),
            });
          }

          return tx.routine.update({
            where: { id },
            data: updateRoutineDto.name ? { name: updateRoutineDto.name } : {},
            include: itemsInclude,
          });
        }),
      'Routine name already exists',
    );
  }

  async remove(id: string, userId: string) {
    await this.findOne(id, userId);
    return this.prisma.routine.delete({ where: { id } });
  }

  private async assertExercisesExist(items: RoutineItemDto[]) {
    const ids = [...new Set(items.map((item) => item.exerciseId))];
    if (ids.length === 0) return;
    const found = await this.prisma.exercise.count({
      where: { id: { in: ids } },
    });
    if (found !== ids.length) {
      throw new BadRequestException('Exercise not found');
    }
  }

  private async assertEquipmentExists(items: RoutineItemDto[]) {
    const ids = [
      ...new Set(
        items.map((item) => item.equipmentId).filter((id) => id != null),
      ),
    ];
    if (ids.length === 0) return;
    const found = await this.prisma.equipment.count({
      where: { id: { in: ids } },
    });
    if (found !== ids.length) {
      throw new BadRequestException('Equipment not found');
    }
  }

  private mapItems(items: RoutineItemDto[]) {
    return items.map((item) => ({
      exerciseId: item.exerciseId,
      equipmentId: item.equipmentId ?? null,
      position: item.position,
      blocks: item.blocks.map(normalizeBlock),
    }));
  }
}
