import { Type } from 'class-transformer';
import {
  IsArray,
  IsNotEmpty,
  IsOptional,
  IsString,
  ValidateNested,
  ArrayMaxSize,
  MaxLength,
} from 'class-validator';
import { NAME_MAX, ROUTINE_ITEMS_MAX } from '@/common/limits';
import { RoutineItemDto } from './create-routine.dto';

export class UpdateRoutineDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(NAME_MAX)
  name?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(ROUTINE_ITEMS_MAX)
  @ValidateNested({ each: true })
  @Type(() => RoutineItemDto)
  items?: RoutineItemDto[];
}
