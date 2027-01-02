import { applyDecorators } from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsPositive,
  Validate,
  ValidateNested,
  ValidatorConstraint,
  type ValidationArguments,
  type ValidatorConstraintInterface,
  ArrayMaxSize,
  Max,
} from 'class-validator';
import { BLOCK_SETS_MAX, RAMP_STEPS_MAX } from '@/common/limits';
import { BLOCK_KINDS, type BlockKind } from '../blocks';

const Count = () => applyDecorators(IsOptional(), IsInt(), IsPositive());

const Sets = () => applyDecorators(Count(), Max(BLOCK_SETS_MAX));

@ValidatorConstraint({ name: 'repsMaxAtLeastReps' })
class RepsMaxAtLeastReps implements ValidatorConstraintInterface {
  validate(repsMax: number, args: ValidationArguments) {
    const { reps } = args.object as { reps?: number | null };
    return reps != null && repsMax >= reps;
  }

  defaultMessage() {
    return 'repsMax must be at least reps';
  }
}

const RepsMax = () => applyDecorators(Count(), Validate(RepsMaxAtLeastReps));

export class RoutineBlockDto {
  @IsIn(BLOCK_KINDS)
  kind: BlockKind;
}

export class WeightRepsBlockDto extends RoutineBlockDto {
  @Sets() sets?: number | null;
  @Count() reps?: number | null;
  @RepsMax() repsMax?: number | null;
}

export class RepsBlockDto extends RoutineBlockDto {
  @Sets() sets?: number | null;
  @Count() reps?: number | null;
  @RepsMax() repsMax?: number | null;
}

export class TimeBlockDto extends RoutineBlockDto {
  @Sets() sets?: number | null;
  @Count() durationSec?: number | null;
}

export class WarmupBlockDto extends RoutineBlockDto {
  @Sets() sets?: number | null;
  @Count() reps?: number | null;
}

export class RampStepDto {
  @Count() reps?: number | null;
  @Count() pct?: number | null;
}

export class RampBlockDto extends RoutineBlockDto {
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(RAMP_STEPS_MAX)
  @ValidateNested({ each: true })
  @Type(() => RampStepDto)
  steps: RampStepDto[];
}

export const blockDiscriminator = {
  keepDiscriminatorProperty: true,
  discriminator: {
    property: 'kind',
    subTypes: [
      { value: WeightRepsBlockDto, name: 'weight_reps' },
      { value: RepsBlockDto, name: 'reps' },
      { value: TimeBlockDto, name: 'time' },
      { value: WarmupBlockDto, name: 'warmup' },
      { value: RampBlockDto, name: 'ramp' },
    ],
  },
};
