import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiBody } from '@nestjs/swagger';
import { TrafficService } from './traffic.service';

@Controller('ai/traffic')
export class TrafficController {
  constructor(private readonly service: TrafficService) {}

  @Post('cars')
  @HttpCode(HttpStatus.OK)
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        url: { type: 'string' },
        conf: { type: 'number' },
        vehicle_classes: { type: 'array', items: { type: 'string' } },
      },
      required: ['url'],
    },
  })
  detect(@Body() body: any) {
    return this.service.detect(body);
  }
}
