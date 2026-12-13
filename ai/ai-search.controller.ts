import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiBody } from '@nestjs/swagger';
import { Public } from '../auth/auth.public';
import { AiSearchService } from './ai-search.service';

@Public()
@Controller('ai')
export class AiSearchController {
  constructor(private readonly service: AiSearchService) {}

  @Post('search')
  @HttpCode(HttpStatus.OK)
  @ApiBody({
    schema: { type: 'object', properties: { query: { type: 'string' } } },
  })
  search(@Body() body: any) {
    return this.service.search(body);
  }
}
