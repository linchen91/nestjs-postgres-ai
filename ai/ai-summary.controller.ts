import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiBody } from '@nestjs/swagger';
import { AiSummaryService } from './ai-summary.service';

@Controller('ai')
export class AiSummaryController {
  constructor(private readonly service: AiSummaryService) {}

  @Post('summary')
  @HttpCode(HttpStatus.OK)
  @ApiBody({
    schema: { type: 'object', properties: { stats: { type: 'object' } } },
  })
  summary(@Body() body: any) {
    return this.service.summarize(body);
  }
}
