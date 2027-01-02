import {
  ArrayUnique,
  IsArray,
  IsNotEmpty,
  IsString,
  IsUUID,
  ArrayMaxSize,
  MaxLength,
} from 'class-validator';
import { NAME_MAX, PROGRAM_ROUTINES_MAX } from '@/common/limits';

export class CreateProgramDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(NAME_MAX)
  name: string;

  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(PROGRAM_ROUTINES_MAX)
  @IsUUID('all', { each: true })
  routineIds: string[];
}
