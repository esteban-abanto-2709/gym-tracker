import { Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsArray,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  ValidateNested,
  ArrayMaxSize,
  MaxLength,
} from 'class-validator';
import { ITEM_BLOCKS_MAX, NAME_MAX, ROUTINE_ITEMS_MAX } from '@/common/limits';
import { RoutineBlockDto, blockDiscriminator } from './routine-block.dto';
import type { BlockInput } from '../blocks';

export class RoutineItemDto {
  @IsUUID()
  exerciseId: string;

  @IsOptional()
  @IsString()
  equipmentId?: string | null;

  @IsInt()
  @Min(0)
  position: number;

  @IsArray()
  @ArrayMaxSize(ITEM_BLOCKS_MAX)
  @ValidateNested({ each: true })
  @Type(() => RoutineBlockDto, blockDiscriminator)
  blocks: BlockInput[];
}

export class CreateRoutineDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(NAME_MAX)
  name: string;

  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(ROUTINE_ITEMS_MAX)
  @ValidateNested({ each: true })
  @Type(() => RoutineItemDto)
  items: RoutineItemDto[];
}
