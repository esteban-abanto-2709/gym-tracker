import { IsOptional, IsString, IsUUID } from 'class-validator';

export class ExerciseProgressDto {
  @IsUUID()
  exerciseId: string;

  @IsOptional()
  @IsString()
  equipmentId?: string;

  @IsOptional()
  @IsUUID()
  routineId?: string;

  @IsOptional()
  @IsString()
  tz?: string;
}
