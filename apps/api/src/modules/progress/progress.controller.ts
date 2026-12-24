import { Controller, Get, Query } from '@nestjs/common';
import {
  CurrentUser,
  type AuthUser,
} from '@/common/decorators/current-user.decorator';
import { ProgressRangeDto } from './dto/progress-range.dto';
import { ProgressService } from './progress.service';

@Controller('progress')
export class ProgressController {
  constructor(private readonly progressService: ProgressService) {}

  @Get()
  async find(@CurrentUser() user: AuthUser, @Query() range: ProgressRangeDto) {
    return this.progressService.find(user.id, range.from, range.to);
  }
}
