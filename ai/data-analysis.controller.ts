import {
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes } from '@nestjs/swagger';
import { DataAnalysisService } from './data-analysis.service';

const fileBody = {
  schema: {
    type: 'object',
    properties: { file: { type: 'string', format: 'binary' } },
  },
};

@Controller('ai')
export class DataAnalysisController {
  constructor(private readonly service: DataAnalysisService) {}

  @Post('data')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  @ApiBody(fileBody)
  analyze(@UploadedFile() file: any) {
    return this.service.analyze(file, false);
  }

  @Post('data/deep')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  @ApiBody(fileBody)
  deepAnalyze(@UploadedFile() file: any) {
    return this.service.analyze(file, true);
  }
}
