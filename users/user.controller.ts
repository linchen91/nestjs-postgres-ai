import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Patch,
  Put,
  Delete,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { UserService } from './user.service';
import { ApiBody } from '@nestjs/swagger';

const userSchema = {
  type: 'object',
  properties: {
    Account: { type: 'string' },
    Pwd: { type: 'string' },
    Name: { type: 'string' },
    Email: { type: 'string' },
    IsActive: { type: 'boolean' },
    RoleId: { type: 'number' },
  },
  required: ['Account', 'Pwd'],
};

@Controller('users')
export class UserController {
  constructor(private readonly service: UserService) {}

  @Post()
  @ApiBody({ schema: userSchema })
  @HttpCode(HttpStatus.OK)
  create(@Body() body: any) {
    return this.service.create(body);
  }

  @Put(':id')
  @ApiBody({ schema: userSchema })
  @HttpCode(HttpStatus.OK)
  replace(@Param('id') id: string, @Body() body: any) {
    return this.service.update(+id, body);
  }

  @Patch(':id')
  @ApiBody({ schema: userSchema })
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
