import { Module } from '@nestjs/common';
import { NewsModule } from '../news/news.module';
import { AiSearchController } from './ai-search.controller';
import { AiSearchService } from './ai-search.service';
import { AiSummaryController } from './ai-summary.controller';
import { AiSummaryService } from './ai-summary.service';
import { DataAnalysisController } from './data-analysis.controller';
import { DataAnalysisService } from './data-analysis.service';
import { LlmService } from './llm.service';
import { TrafficController } from './traffic.controller';
import { TrafficService } from './traffic.service';

@Module({
  imports: [NewsModule],
  controllers: [
    AiSummaryController,
    AiSearchController,
    DataAnalysisController,
    TrafficController,
  ],
  providers: [
    LlmService,
    AiSummaryService,
    AiSearchService,
    DataAnalysisService,
    TrafficService,
  ],
  exports: [LlmService],
})
export class AiModule {}
