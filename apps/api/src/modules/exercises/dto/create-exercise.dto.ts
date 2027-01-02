import { Mechanic, Muscle } from '@prisma/client';
import {
  IsArray,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { NAME_MAX } from '@/common/limits';

export class CreateExerciseDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(NAME_MAX)
  name: string;

  @IsOptional()
  @IsArray()
  @IsEnum(Muscle, { each: true })
  primaryMuscles?: Muscle[];

  @IsOptional()
  @IsArray()
  @IsEnum(Muscle, { each: true })
  secondaryMuscles?: Muscle[];

  @IsOptional()
  @IsEnum(Mechanic)
  mechanic?: Mechanic;
}
