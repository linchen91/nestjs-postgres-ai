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
} from '@nestjs/common';
import { ApiBody } from '@nestjs/swagger';
import { RolesService } from './role.service';

const roleSchema = {
  type: 'object',
  properties: {
    Name: { type: 'string' },
    DeviceIds: { type: 'array', items: { type: 'number' } },
  },
  required: ['Name'],
};

@Controller('roles')
export class RolesController {
  constructor(private readonly service: RolesService) {}

  @Post()
  @ApiBody({ schema: roleSchema })
  @HttpCode(HttpStatus.OK)
  create(@Body() body: any) {
    return this.service.create(body);
  }

  @Put(':id')
  @ApiBody({ schema: roleSchema })
  @HttpCode(HttpStatus.OK)
  replace(@Param('id') id: string, @Body() body: any) {
    return this.service.update(+id, body);
  }

  @Patch(':id')
  @ApiBody({ schema: roleSchema })
  @HttpCode(HttpStatus.OK)
  update(@Param('id') id: string, @Body() body: any) {
    return this.service.update(+id, body);
  }

  @Get()
  findAll() {
    return this.service.findAll();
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
