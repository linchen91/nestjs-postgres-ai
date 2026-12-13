import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBody } from '@nestjs/swagger';
import { DeviceService } from './device.service';

const deviceSchema = {
  type: 'object',
  properties: {
    Code: { type: 'string' },
    Name: { type: 'string' },
    DeviceType: { type: 'string' },
    Params: { type: 'string' },
    Lat: { type: 'number' },
    Lng: { type: 'number' },
    IsActive: { type: 'boolean' },
    Status: { type: 'string' },
  },
  required: ['Code'],
};

@Controller('devices')
export class DeviceController {
  constructor(private readonly service: DeviceService) {}

  @Post()
  @ApiBody({ schema: deviceSchema })
  @HttpCode(HttpStatus.OK)
  create(@Body() body: any) {
    return this.service.create(body);
  }

  @Put(':id')
  @ApiBody({ schema: deviceSchema })
  @HttpCode(HttpStatus.OK)
  replace(@Param('id') id: string, @Body() body: any) {
    return this.service.update(+id, body);
  }

  @Patch(':id')
  @ApiBody({ schema: deviceSchema })
  @HttpCode(HttpStatus.OK)
  update(@Param('id') id: string, @Body() body: any) {
    return this.service.update(+id, body);
  }

  @Get()
  findAll(@Query('user_account') userAccount?: string) {
    return this.service.findAll(userAccount);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.service.findOne(+id);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  remove(@Param('id') id: string) {
    return this.service.remove(+id);
  }
}
