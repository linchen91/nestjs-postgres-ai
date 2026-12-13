import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
} from '@nestjs/common';
import { EventInDto } from './event.dto';
import { EventService } from './event.service';

@Controller('events')
export class EventController {
  constructor(private readonly service: EventService) {}

  @Get()
  findAll() {
    return this.service.snapshot();
  }

  @Post()
  @HttpCode(HttpStatus.OK)
  add(@Body() body: EventInDto) {
    return this.service.upsert(body);
  }
}
