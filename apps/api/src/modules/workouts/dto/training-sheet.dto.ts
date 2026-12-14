import { IsOptional, IsString, IsUUID } from 'class-validator';

export class TrainingSheetDto {
  @IsOptional()
  @IsString()
  tz?: string;

  @IsOptional()
  @IsUUID()
  sessionId?: string;
}

export class ExerciseSheetDto extends TrainingSheetDto {
  @IsUUID()
  exerciseId: string;
}
