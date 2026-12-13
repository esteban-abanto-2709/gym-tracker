import {
  Controller,
  Post,
  Body,
  Get,
  Patch,
  Put,
  Param,
  Delete,
  Query,
  ParseEnumPipe,
  ParseIntPipe,
  ParseUUIDPipe,
} from '@nestjs/common';
import { SetType } from '@prisma/client';
import { WorkoutsService } from './workouts.service';
import { CreateWorkoutDto } from './dto/create-workout.dto';
import { UpdateWorkoutDto } from './dto/update-workout.dto';
import { WorkoutRangeDto } from './dto/workout-range.dto';
import { ExerciseSheetDto } from './dto/training-sheet.dto';
import {
  CurrentUser,
  type AuthUser,
} from '@/common/decorators/current-user.decorator';

@Controller('workouts')
export class WorkoutsController {
  constructor(private readonly workoutsService: WorkoutsService) {}

  @Post()
  async create(
    @CurrentUser() user: AuthUser,
    @Body() createWorkoutDto: CreateWorkoutDto,
  ) {
    return this.workoutsService.create(user.id, createWorkoutDto);
  }

  @Get('recommendation')
  async getRecommendation(
    @CurrentUser() user: AuthUser,
    @Query('exerciseId') exerciseId: string,
    @Query('equipmentId') equipmentId?: string,
    @Query('setType', new ParseEnumPipe(SetType, { optional: true }))
    setType?: SetType,
    @Query('step', new ParseIntPipe({ optional: true })) step?: number,
  ) {
    return this.workoutsService.getRecommendation(
      user.id,
      exerciseId,
      equipmentId,
      setType,
      step,
    );
  }

  @Get('progress')
  async getProgress(
    @CurrentUser() user: AuthUser,
    @Query('exerciseId') exerciseId: string,
    @Query('routineId') routineId?: string,
    @Query('tz') tz?: string,
  ) {
    return this.workoutsService.getProgress(user.id, exerciseId, routineId, tz);
  }

  @Get('sheet')
  async getSheet(
    @CurrentUser() user: AuthUser,
    @Query() { exerciseId, tz, sessionId }: ExerciseSheetDto,
  ) {
    return this.workoutsService.getExerciseSheet(
      user.id,
      exerciseId,
      tz,
      sessionId,
    );
  }

  @Get()
  async findAll(
    @CurrentUser() user: AuthUser,
    @Query() range: WorkoutRangeDto,
  ) {
    return this.workoutsService.findAll(user.id, range.from, range.to);
  }

  @Put('client/:clientId')
  async saveByClientId(
    @CurrentUser() user: AuthUser,
    @Param('clientId', ParseUUIDPipe) clientId: string,
    @Body() createWorkoutDto: CreateWorkoutDto,
  ) {
    return this.workoutsService.saveByClientId(
      user.id,
      clientId,
      createWorkoutDto,
    );
  }

  @Delete('client/:clientId')
  async removeByClientId(
    @CurrentUser() user: AuthUser,
    @Param('clientId', ParseUUIDPipe) clientId: string,
  ) {
    return this.workoutsService.removeByClientId(user.id, clientId);
  }

  @Patch(':id')
  async update(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() updateWorkoutDto: UpdateWorkoutDto,
  ) {
    return this.workoutsService.update(id, user.id, updateWorkoutDto);
  }

  @Delete(':id')
  async remove(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.workoutsService.remove(id, user.id);
  }
}
