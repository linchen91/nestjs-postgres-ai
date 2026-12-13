import {
  Controller,
  Get,
  HttpException,
  HttpStatus,
  Query,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { Public } from '../auth/auth.public';
import { NewsService } from './news.service';

@Public()
@Controller('news')
export class NewsController {
  constructor(private readonly service: NewsService) {}

  @Get()
  async get(
    @Query('force') force: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');

    try {
      return await this.service.get(
        force === '1' || force === 'true' || force === 'yes',
      );
    } catch (error) {
      throw new HttpException(
        `Failed to fetch traffic data: ${(error as Error).message}`,
        HttpStatus.BAD_GATEWAY,
      );
    }
  }
}
