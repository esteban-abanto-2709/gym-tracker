import { BadRequestException, NotFoundException } from '@nestjs/common';
import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { MeasurementsService } from './measurements.service';
import { UpsertMeasurementDto } from './dto/upsert-measurement.dto';
import { UpdateMeDto } from '../auth/dto/update-me.dto';
import { PrismaService } from '@/providers/prisma/prisma.service';
import { toLocalDateString } from '@/common/timezone.util';

type UpsertArgs = {
  where: { userId_date: { userId: string; date: Date } };
  create: object;
  update: object;
};

const setup = () => {
  const bodyMeasurement = {
    upsert: jest.fn(({ create }: UpsertArgs) => Promise.resolve({ ...create })),
    deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
  };
  const service = new MeasurementsService({
    bodyMeasurement,
  } as unknown as PrismaService);
  return { service, bodyMeasurement };
};

describe('MeasurementsService', () => {
  it('saves a measurement with a single value and returns it with a plain date', async () => {
    const { service, bodyMeasurement } = setup();

    const saved = await service.upsert('u1', {
      date: '2026-10-08',
      weightKg: 77.9,
    });

    expect(saved).toEqual({
      date: '2026-10-08',
      weightKg: 77.9,
      bodyFatPct: null,
      heightCm: null,
    });
    const arg = bodyMeasurement.upsert.mock.calls[0][0];
    expect(arg.where.userId_date.date.toISOString()).toBe(
      '2026-10-08T00:00:00.000Z',
    );
    expect(arg.update).toEqual({
      weightKg: 77.9,
      bodyFatPct: null,
      heightCm: null,
    });
  });

  it('rejects a measurement with no values', async () => {
    const { service, bodyMeasurement } = setup();
    await expect(
      service.upsert('u1', { date: '2026-10-08', weightKg: null }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(bodyMeasurement.upsert).not.toHaveBeenCalled();
  });

  it('deleting a date with no measurement or a malformed one returns 404', async () => {
    const { service, bodyMeasurement } = setup();
    await expect(service.remove('u1', 'ayer')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    bodyMeasurement.deleteMany.mockResolvedValueOnce({ count: 0 });
    await expect(service.remove('u1', '2026-10-01')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});

describe('UpsertMeasurementDto', () => {
  const errorsFor = async (payload: Record<string, unknown>) =>
    (await validate(plainToInstance(UpsertMeasurementDto, payload))).map(
      (e) => e.property,
    );

  it('accepts any combination of optional values', async () => {
    expect(await errorsFor({ date: '2026-10-08', heightCm: 172 })).toEqual([]);
    expect(
      await errorsFor({ date: '2026-10-08', weightKg: 77.9, bodyFatPct: 18.2 }),
    ).toEqual([]);
  });

  it('rejects future, impossible or malformed dates', async () => {
    const tomorrow = new Date(Date.now() + 2 * 86_400_000);
    for (const date of [
      toLocalDateString(tomorrow),
      '2026-02-30',
      '08/10/2026',
    ]) {
      expect(await errorsFor({ date, weightKg: 70 })).toContain('date');
    }
  });

  it('rejects out-of-range values', async () => {
    const errors = await errorsFor({
      date: '2026-10-08',
      weightKg: 5,
      bodyFatPct: 90,
      heightCm: 20,
    });
    expect(errors).toEqual(['weightKg', 'bodyFatPct', 'heightCm']);
  });
});

describe('UpdateMeDto', () => {
  const errorsFor = async (payload: Record<string, unknown>) =>
    validate(plainToInstance(UpdateMeDto, payload));

  it('accepts a birth date or null to clear it', async () => {
    expect(await errorsFor({ birthDate: '1997-09-27' })).toHaveLength(0);
    expect(await errorsFor({ birthDate: null })).toHaveLength(0);
  });

  it('accepts updating only some fields and rejects future dates', async () => {
    expect(await errorsFor({})).toHaveLength(0);
    expect(await errorsFor({ birthDate: '2999-01-01' })).toHaveLength(1);
  });

  it('accepts es or en as the exercise language and rejects anything else', async () => {
    expect(await errorsFor({ exerciseLocale: 'es' })).toHaveLength(0);
    expect(await errorsFor({ exerciseLocale: 'en' })).toHaveLength(0);
    expect(await errorsFor({ exerciseLocale: null })).toHaveLength(1);
    expect(await errorsFor({ exerciseLocale: 'fr' })).toHaveLength(1);
  });

  it('accepts system, light or dark as the theme and rejects anything else', async () => {
    expect(await errorsFor({ theme: 'system' })).toHaveLength(0);
    expect(await errorsFor({ theme: 'light' })).toHaveLength(0);
    expect(await errorsFor({ theme: 'dark' })).toHaveLength(0);
    expect(await errorsFor({ theme: null })).toHaveLength(1);
    expect(await errorsFor({ theme: 'dracula' })).toHaveLength(1);
  });
});
