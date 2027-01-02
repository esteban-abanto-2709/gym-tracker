import {
  IsInt,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
  Max,
  Min,
  MaxLength,
} from 'class-validator';
import { OPINION_MAX } from '@/common/limits';
import { MAX_INT4, NotWithDuration } from './create-workout.dto';

export class UpdateWorkoutDto {
  @IsOptional()
  @IsUUID()
  exerciseId?: string;

  @IsOptional()
  @IsInt()
  @IsPositive()
  @Max(MAX_INT4)
  reps?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @NotWithDuration()
  weight?: number | null;

  @IsOptional()
  @IsInt()
  @IsPositive()
  @Max(MAX_INT4)
  durationSec?: number | null;

  @IsOptional()
  @IsString()
  @MaxLength(OPINION_MAX)
  opinion?: string;

  @IsOptional()
  @IsString()
  equipmentId?: string;
}
