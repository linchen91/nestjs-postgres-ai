import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { createHash } from 'crypto';
import { extname } from 'path';
import * as XLSX from 'xlsx';
import Papa from 'papaparse';
import { XMLParser } from 'fast-xml-parser';
import * as cheerio from 'cheerio';
import { marked } from 'marked';
import { LlmService } from './llm.service';

type Row = Record<string, any>;

const ACCEPTED_EXTENSIONS = new Set([
  '.csv',
  '.tsv',
  '.xls',
  '.xlsx',
  '.json',
  '.jsonl',
  '.ndjson',
  '.xml',
  '.html',
  '.htm',
]);

const MONTH_ORDER = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const MONTH_NAME_RE = /^(month[_\s]*name|month|月份|月名)$/i;
const MONTH_NUM_RE = /^(month[_\s]*number|month[_\s]*num|month_no|月份号)$/i;
const DATE_RE = /(date|time|datetime|日期|时间)/i;
const YEAR_RE = /^(year|年份|年)$/i;
const QUARTER_RE = /^(quarter|季度|q[1-4])$/i;
const DAY_RE = /^(day|day[_\s-]*(name|number|num|of[_\s-]*week)|weekday)$/i;
const IDENTIFIER_RE =
  /(^|[_\s-])(id|index|row|record|account|customer|product|postal|zip|code)([_\s-]|$)/i;
const TIME_NAME_RE =
  /^(month([_\s-]*(number|num|no))?|year|quarter|day([_\s-]*(name|number|num|of[_\s-]*week))?|weekday)$/i;
const GEO_RE = /(^|[_\s-])(country|countries|nation|city|cities)([_\s-]|$)/i;
const BUSINESS_DIMENSION_RE =
  /(^|[_\s-])(country|countries|nation|city|cities|category|categories|region|state|province|segment|type)([_\s-]|$)/i;

const PREFERRED_CHART_COLUMNS = [
  'Sales',
  'Profit',
  'Revenue',
  'Amount',
  'Total',
  'Units Sold',
  'Quantity',
  'Count',
  'Value',
];

function round(value: number, digits = 2) {
  if (!Number.isFinite(value)) return 0;
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function median(values: number[]) {
  if (!values.length) return NaN;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[middle - 1] + sorted[middle]) / 2
    : sorted[middle];
}

function quantile(values: number[], q: number) {
  if (!values.length) return NaN;
  const sorted = [...values].sort((a, b) => a - b);
  const position = (sorted.length - 1) * q;
  const base = Math.floor(position);
  const rest = position - base;
  if (sorted[base + 1] !== undefined) {
    return sorted[base] + rest * (sorted[base + 1] - sorted[base]);
  }
  return sorted[base];
}

function mean(values: number[]) {
  return values.length
    ? values.reduce((sum, value) => sum + value, 0) / values.length
    : NaN;
}

function std(values: number[]) {
  if (values.length < 2) return NaN;
  const avg = mean(values);
  return Math.sqrt(
    values.reduce((sum, value) => sum + (value - avg) ** 2, 0) /
      (values.length - 1),
  );
}

function toNumber(value: any): number | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (value instanceof Date) return value.getTime();
  const text = String(value).trim().replace(/,/g, '');
  if (!text) return null;
  const number = Number(text);
  return Number.isFinite(number) ? number : null;
}

function asRecords(value: any): Row[] {
  if (Array.isArray(value)) {
    return value.filter(
      (item) =>
        item !== null && typeof item === 'object' && !Array.isArray(item),
    );
  }
  if (value && typeof value === 'object') {
    return [value];
  }
  return [];
}

/** Find the largest array of objects anywhere in a parsed JSON/XML tree. */
function findLargestRecordArray(value: any, depth = 0): Row[] {
  if (depth > 6 || value === null || value === undefined) return [];
  let best: Row[] = [];
  if (Array.isArray(value)) {
    const rows = value.filter(
      (item) =>
        item !== null && typeof item === 'object' && !Array.isArray(item),
    );
    if (rows.length > best.length) best = rows;
    for (const item of value) {
      const nested = findLargestRecordArray(item, depth + 1);
      if (nested.length > best.length) best = nested;
    }
    return best;
  }
  if (typeof value === 'object') {
    for (const child of Object.values(value)) {
      const nested = findLargestRecordArray(child, depth + 1);
      if (nested.length > best.length) best = nested;
    }
  }
  return best;
}

function normalizeKey(key: string) {
  return String(key ?? '').trim();
}

function normalizeRecords(rows: Row[]): Row[] {
  return rows
    .filter((row) => row && typeof row === 'object')
    .map((row) => {
      const result: Row = {};
      for (const [key, value] of Object.entries(row)) {
        const name = normalizeKey(key);
        if (!name) continue;
        if (value instanceof Date) result[name] = value.toISOString();
        else if (typeof value === 'number' && !Number.isFinite(value))
          result[name] = 0;
        else result[name] = value;
      }
      return result;
    });
}

function columnsOf(rows: Row[]): string[] {
  const columns: string[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    for (const key of Object.keys(row)) {
      if (!seen.has(key)) {
        seen.add(key);
        columns.push(key);
      }
    }
  }
  return columns;
}

function detectTimeColumns(columns: string[]) {
  const info: any = {
    month_name_col: null,
    month_num_col: null,
    date_col: null,
    year_col: null,
    quarter_col: null,
    day_cols: [] as string[],
  };
  for (const column of columns) {
    if (MONTH_NAME_RE.test(column)) info.month_name_col = column;
    else if (MONTH_NUM_RE.test(column)) info.month_num_col = column;
    else if (DATE_RE.test(column)) info.date_col = column;
    else if (YEAR_RE.test(column)) info.year_col = column;
    else if (QUARTER_RE.test(column)) info.quarter_col = column;
    else if (DAY_RE.test(column)) info.day_cols.push(column);
  }
  return info;
}

function uniqueValueCount(rows: Row[], column: string) {
  const values = new Set<string>();
  for (const row of rows) {
    const value = row[column];
    if (value === null || value === undefined || value === '') continue;
    values.add(String(value));
  }
  return values.size;
}

function chartNumericColumns(rows: Row[], columns: string[]): string[] {
  const measures: string[] = [];
  for (const column of columns) {
    const name = String(column).trim();
    if (IDENTIFIER_RE.test(name) || TIME_NAME_RE.test(name)) continue;

    const values = rows
      .map((row) => toNumber(row[column]))
      .filter((value): value is number => value !== null);
    const threshold = Math.max(4, Math.floor(rows.length * 0.8));
    if (values.length < threshold) continue;
    if (new Set(values).size <= 1) continue;

    for (const row of rows) {
      const converted = toNumber(row[column]);
      row[column] = converted === null ? 0 : converted;
    }
    measures.push(column);
  }
  return measures;
}

function detectCategoryColumns(
  rows: Row[],
  columns: string[],
  timeInfo: any,
): string[] {
  const timeColumns = new Set<string>();
  for (const value of [
    timeInfo.month_name_col,
    timeInfo.month_num_col,
    timeInfo.date_col,
    timeInfo.year_col,
    timeInfo.quarter_col,
    ...(timeInfo.day_cols ?? []),
  ]) {
    if (value) timeColumns.add(value);
  }

  const categories: string[] = [];
  for (const column of columns) {
    if (timeColumns.has(column)) continue;
    const isString = rows.some((row) => typeof row[column] === 'string');
    if (!isString) continue;
    const distinct = uniqueValueCount(rows, column);
    const maxCategories = BUSINESS_DIMENSION_RE.test(column) ? 1000 : 200;
    if (distinct >= 2 && distinct <= maxCategories) categories.push(column);
  }

  for (const column of timeInfo.day_cols ?? []) {
    const distinct = uniqueValueCount(rows, column);
    if (distinct >= 2 && distinct <= 31 && !categories.includes(column)) {
      categories.push(column);
    }
  }
  return categories;
}

function detectReportLanguage(rows: Row[]) {
  const sample = rows
    .slice(0, 100)
    .flatMap((row) => [
      ...Object.keys(row),
      ...Object.values(row).filter((value) => typeof value === 'string'),
    ])
    .slice(0, 800)
    .join(' ')
    .toLowerCase();

  if (/[\u3040-\u30ff]/.test(sample)) return 'Japanese';
  if (/[\uac00-\ud7af]/.test(sample)) return 'Korean';
  if (/[\u4e00-\u9fff]/.test(sample)) return 'Chinese';
  if (/[\u0600-\u06ff]/.test(sample)) return 'Arabic';
  if (/[\u0400-\u04ff]/.test(sample)) return 'Russian';

  const words = new Set(sample.match(/[a-zÀ-ÿ]+/g) ?? []);
  const indicators: Record<string, Set<string>> = {
    Spanish: new Set([
      'de',
      'la',
      'el',
      'los',
      'las',
      'para',
      'ventas',
      'fecha',
    ]),
    French: new Set(['de', 'la', 'le', 'les', 'des', 'pour', 'ventes', 'date']),
    German: new Set([
      'der',
      'die',
      'das',
      'und',
      'mit',
      'für',
      'umsatz',
      'datum',
    ]),
    Portuguese: new Set(['de', 'da', 'do', 'dos', 'para', 'vendas', 'data']),
    Italian: new Set(['di', 'il', 'la', 'gli', 'per', 'vendite', 'data']),
  };
  let best = 'English';
  let bestScore = 0;
  for (const [language, terms] of Object.entries(indicators)) {
    let score = 0;
    for (const word of words) if (terms.has(word)) score++;
    if (score > bestScore) {
      best = language;
      bestScore = score;
    }
  }
  return bestScore >= 2 ? best : 'English';
}

function parseMonthKey(value: any): string | null {
  if (value === null || value === undefined || value === '') return null;
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return `${value.getUTCFullYear()}-${String(value.getUTCMonth() + 1).padStart(2, '0')}`;
  }
  if (typeof value === 'number' && value > 20000 && value < 80000) {
    const parsed = XLSX.SSF.parse_date_code(value);
    if (parsed) {
      return `${parsed.y}-${String(parsed.m).padStart(2, '0')}`;
    }
  }
  const parsed = new Date(String(value));
  if (Number.isNaN(parsed.getTime())) return null;
  return `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}`;
}

function computeStatistics(rows: Row[], numericColumns: string[]) {
  const numeric_stats: any = {};
  for (const column of numericColumns) {
    const values = rows
      .map((row) => toNumber(row[column]))
      .filter((value): value is number => value !== null);
    if (!values.length) continue;
    numeric_stats[column] = {
      count: values.length,
      mean: round(mean(values)),
      median: round(median(values)),
      std: round(std(values)),
      min: round(Math.min(...values)),
      max: round(Math.max(...values)),
      q25: round(quantile(values, 0.25)),
      q75: round(quantile(values, 0.75)),
    };
  }

  const categorical_stats: any = {};
  for (const column of columnsOf(rows)) {
    if (numericColumns.includes(column)) continue;
    const counts = new Map<string, number>();
    for (const row of rows) {
      const value = row[column];
      if (value === null || value === undefined || value === '') continue;
      const key = String(value);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    if (!counts.size) continue;
    const top = Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 10);
    categorical_stats[column] = {
      unique_count: counts.size,
      top_values: Object.fromEntries(top),
    };
  }

  return {
    shape: `${rows.length} rows, ${columnsOf(rows).length} columns`,
    numeric_stats,
    categorical_stats,
  };
}

function detectAnomalies(
  rows: Row[],
  numericColumns: string[],
  maxExamples = 10,
) {
  const anomalies: any = {};
  let totalOutliers = 0;
  let columnsChecked = 0;
  const geographyColumns = columnsOf(rows).filter((column) =>
    GEO_RE.test(String(column)),
  );

  for (const column of numericColumns) {
    const series = rows
      .map((row, index) => ({ index, value: toNumber(row[column]) }))
      .filter(
        (entry): entry is { index: number; value: number } =>
          entry.value !== null,
      );
    if (series.length < 4) continue;
    columnsChecked++;

    const values = series.map((entry) => entry.value);
    const q1 = quantile(values, 0.25);
    const q3 = quantile(values, 0.75);
    const iqr = q3 - q1;
    const lowerFence = q1 - 1.5 * iqr;
    const upperFence = q3 + 1.5 * iqr;
    const avg = mean(values);
    const deviation = Math.sqrt(
      values.reduce((sum, value) => sum + (value - avg) ** 2, 0) /
        values.length,
    );

    const flagged = series.filter(
      (entry) => entry.value < lowerFence || entry.value > upperFence,
    );
    if (!flagged.length) continue;

    const examples = flagged
      .map((entry) => {
        const example: any = {
          row: entry.index,
          value: round(entry.value),
          z_score: deviation ? round((entry.value - avg) / deviation) : 0,
        };
        if (geographyColumns.length) {
          example.location = {};
          for (const locationColumn of geographyColumns) {
            const value = rows[entry.index]?.[locationColumn];
            if (value !== null && value !== undefined && value !== '') {
              example.location[String(locationColumn)] = String(value);
            }
          }
        }
        return example;
      })
      .sort((a, b) => Math.abs(b.z_score) - Math.abs(a.z_score));

    totalOutliers += flagged.length;
    anomalies[column] = {
      lower_fence: round(lowerFence),
      upper_fence: round(upperFence),
      count: flagged.length,
      examples: examples.slice(0, maxExamples),
    };
  }

  return {
    method: 'IQR (Tukey fences: below Q1 - 1.5*IQR or above Q3 + 1.5*IQR)',
    rows_checked: rows.length,
    columns_checked: columnsChecked,
    total_outliers: totalOutliers,
    anomalies,
  };
}

function groupAggregate(
  rows: Row[],
  groupColumn: string,
  valueColumn: string,
  orderedGroups?: string[],
) {
  const groups = orderedGroups
    ? [...orderedGroups]
    : Array.from(
        new Set(
          rows
            .map((row) => row[groupColumn])
            .filter(
              (value) => value !== null && value !== undefined && value !== '',
            )
            .map((value) => String(value)),
        ),
      ).sort();

  const sum = new Map<string, number>();
  const values = new Map<string, number[]>();
  for (const group of groups) {
    sum.set(group, 0);
    values.set(group, []);
  }
  for (const row of rows) {
    const groupValue = row[groupColumn];
    if (groupValue === null || groupValue === undefined || groupValue === '')
      continue;
    const group = String(groupValue);
    if (!sum.has(group)) {
      sum.set(group, 0);
      values.set(group, []);
    }
    const value = toNumber(row[valueColumn]);
    if (value === null) continue;
    sum.set(group, (sum.get(group) ?? 0) + value);
    values.get(group)!.push(value);
  }

  return {
    categories: groups,
    sum: groups.map((group) => round(sum.get(group) ?? 0)),
    mean: groups.map((group) => {
      const groupValues = values.get(group) ?? [];
      return groupValues.length ? round(mean(groupValues)) : 0;
    }),
  };
}

function aggregateForCharting(
  rows: Row[],
  numericColumns: string[],
  timeInfo: any,
  categoryColumns: string[],
  language: string,
) {
  const result: any = {
    total_rows: rows.length,
    numeric_columns: numericColumns,
    time_columns_detected: Object.fromEntries(
      Object.entries(timeInfo).filter(
        ([, value]) =>
          value !== null && (!Array.isArray(value) || value.length),
      ),
    ),
    report_language: language,
  };

  const monthName = timeInfo.month_name_col;
  const monthNumber = timeInfo.month_num_col;

  if (monthName && rows.some((row) => row[monthName] !== undefined)) {
    let orderedMonths: string[];
    if (monthNumber) {
      const monthMap = new Map<string, number>();
      for (const row of rows) {
        const name = row[monthName];
        if (name === null || name === undefined || name === '') continue;
        const key = String(name);
        const number = toNumber(row[monthNumber]);
        if (
          !monthMap.has(key) ||
          (number !== null && number < (monthMap.get(key) ?? Infinity))
        ) {
          if (number !== null) monthMap.set(key, number);
        }
      }
      orderedMonths = Array.from(monthMap.keys()).sort(
        (a, b) => (monthMap.get(a) ?? 0) - (monthMap.get(b) ?? 0),
      );
    } else {
      const present = new Set(
        rows.map((row) => String(row[monthName] ?? '')).filter(Boolean),
      );
      orderedMonths = MONTH_ORDER.filter((month) => present.has(month));
      if (!orderedMonths.length) orderedMonths = Array.from(present).sort();
    }

    const monthly: any = {};
    for (const column of numericColumns) {
      if (column === monthNumber || column === timeInfo.year_col) continue;
      monthly[column] = groupAggregate(rows, monthName, column, orderedMonths);
    }
    if (Object.keys(monthly).length) {
      result.monthly_aggregation = monthly;
      result.chart_categories = orderedMonths;
    }
  } else if (timeInfo.date_col) {
    const dateColumn = timeInfo.date_col;
    const validRows: Row[] = [];
    for (const row of rows) {
      const key = parseMonthKey(row[dateColumn]);
      if (key) validRows.push({ ...row, _chart_month: key });
    }
    if (validRows.length >= Math.max(2, Math.floor(rows.length * 0.8))) {
      const orderedMonths = Array.from(
        new Set(validRows.map((row) => String(row._chart_month))),
      ).sort();
      const monthly: any = {};
      for (const column of numericColumns) {
        if (column === dateColumn) continue;
        monthly[column] = groupAggregate(
          validRows,
          '_chart_month',
          column,
          orderedMonths,
        );
      }
      if (Object.keys(monthly).length) {
        result.monthly_aggregation = monthly;
        result.chart_categories = orderedMonths;
      }
    }
  }

  if (categoryColumns.length) {
    const categoryAgg: any = {};
    const preferred = PREFERRED_CHART_COLUMNS.filter((column) =>
      numericColumns.includes(column),
    );
    const priority = [
      ...preferred,
      ...numericColumns.filter((column) => !preferred.includes(column)),
    ];

    for (const categoryColumn of categoryColumns) {
      categoryAgg[categoryColumn] = {};
      for (const numericColumn of priority) {
        const counts = new Map<string, number>();
        for (const row of rows) {
          const category = row[categoryColumn];
          if (category === null || category === undefined || category === '')
            continue;
          const key = String(category);
          const value = toNumber(row[numericColumn]);
          if (value === null) continue;
          counts.set(key, (counts.get(key) ?? 0) + value);
        }
        if (!counts.size) continue;
        const sorted = Array.from(counts.entries()).sort(
          (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
        );
        categoryAgg[categoryColumn][numericColumn] = {
          categories: sorted.map(([category]) => category),
          sum: sorted.map(([, total]) => round(total)),
        };
      }
    }
    result.category_aggregation = categoryAgg;

    // Grouped bars: geography dimension vs. other categorical dimensions.
    const geoColumns = categoryColumns.filter((column) => GEO_RE.test(column));
    const splitColumns = categoryColumns.filter(
      (column) => !geoColumns.includes(column),
    );
    const grouped: any = {};
    for (const geoColumn of geoColumns) {
      grouped[geoColumn] = {};
      for (const splitColumn of splitColumns) {
        const counts = new Map<string, number>();
        for (const row of rows) {
          const key = String(row[splitColumn] ?? '');
          if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
        }
        const splitValues = Array.from(counts.entries())
          .sort((a, b) => b[1] - a[1])
          .slice(0, 12)
          .map(([key]) => key);
        if (!splitValues.length) continue;

        const subset = rows.filter((row) =>
          splitValues.includes(String(row[splitColumn] ?? '')),
        );
        grouped[geoColumn][splitColumn] = {};
        for (const numericColumn of priority) {
          const pivot = new Map<string, Map<string, number>>();
          const locations = new Set<string>();
          for (const row of subset) {
            const location = String(row[geoColumn] ?? '');
            const level = String(row[splitColumn] ?? '');
            const value = toNumber(row[numericColumn]);
            if (!location || !level || value === null) continue;
            locations.add(location);
            if (!pivot.has(location)) pivot.set(location, new Map());
            const levels = pivot.get(location)!;
            levels.set(level, (levels.get(level) ?? 0) + value);
          }
          if (!locations.size || !pivot.size) continue;

          const orderedLocations = Array.from(locations).sort((a, b) => {
            const totalA = Array.from(pivot.get(a)?.values() ?? []).reduce(
              (sum, value) => sum + value,
              0,
            );
            const totalB = Array.from(pivot.get(b)?.values() ?? []).reduce(
              (sum, value) => sum + value,
              0,
            );
            return totalB - totalA;
          });
          grouped[geoColumn][splitColumn][numericColumn] = {
            categories: orderedLocations,
            series: splitValues.map((level) => ({
              name: level,
              values: orderedLocations.map((location) =>
                round(pivot.get(location)?.get(level) ?? 0),
              ),
            })),
          };
        }
      }
    }
    result.grouped_category_aggregation = grouped;
  }

  return result;
}

function pickChartColumn(monthly: any): string | null {
  if (!monthly) return null;
  for (const preferred of PREFERRED_CHART_COLUMNS) {
    if (preferred in monthly) return preferred;
  }
  const skip = new Set(['Month Number', 'Year', 'Quarter']);
  for (const column of Object.keys(monthly)) {
    if (!skip.has(column)) return column;
  }
  return null;
}

function findAnomalyMarkers(
  chartColumn: string,
  categories: string[],
  sums: number[],
  anomalies: any,
) {
  if (!anomalies?.anomalies?.[chartColumn] || !sums.length) return [];
  const avg = mean(sums);
  const deviation = Math.sqrt(
    sums.reduce((sum, value) => sum + (value - avg) ** 2, 0) / sums.length,
  );
  const markers: Array<[number, number]> = [];
  sums.forEach((value, index) => {
    const z = deviation ? (value - avg) / deviation : 0;
    if (Math.abs(z) > 1.5) markers.push([index, round(value)]);
  });
  if (markers.length) return markers;

  return sums
    .map((value, index) => [index, value] as [number, number])
    .sort((a, b) => b[1] - a[1])
    .slice(0, Math.min(2, sums.length))
    .map(([index, value]) => [index, round(value)]);
}

function buildDeterministicChart(aggregated: any, anomalies: any) {
  if (!aggregated) return null;
  const monthly = aggregated.monthly_aggregation;
  const category = aggregated.category_aggregation;

  if (monthly && Object.keys(monthly).length) {
    const chartColumn = pickChartColumn(monthly);
    if (!chartColumn) return null;
    const categories: string[] = monthly[chartColumn].categories ?? [];
    if (!categories.length) return null;

    const chartColumns = [
      ...PREFERRED_CHART_COLUMNS.filter((column) => column in monthly),
      ...Object.keys(monthly).filter(
        (column) =>
          !PREFERRED_CHART_COLUMNS.includes(column) &&
          !['Month Number', 'Year', 'Quarter'].includes(column),
      ),
    ].filter(
      (column) => (monthly[column].sum ?? []).length === categories.length,
    );
    if (!chartColumns.length) return null;

    const sums = (monthly[chartColumn].sum ?? []).map((value: number) =>
      round(Number(value)),
    );
    const markers = findAnomalyMarkers(
      chartColumn,
      categories,
      sums,
      anomalies,
    );

    const series: any[] = chartColumns.map((column) => ({
      name: String(column),
      data: (monthly[column].sum ?? []).map((value: number) =>
        round(Number(value)),
      ),
      type: 'line',
      smooth: true,
      emphasis: { focus: 'series' },
      lineStyle: { width: 2 },
    }));
    if (markers.length) {
      series.push({
        name: 'Anomalies',
        type: 'scatter',
        data: markers,
        symbolSize: 12,
        itemStyle: { color: '#dc3545' },
      });
    }

    return {
      title: { text: String(chartColumn), left: 'center' },
      tooltip: { trigger: 'axis' },
      legend: { bottom: 0 },
      grid: {
        left: '10%',
        right: '10%',
        bottom: '15%',
        top: '15%',
        containLabel: true,
      },
      xAxis: { type: 'category', boundaryGap: false, data: categories },
      yAxis: { type: 'value', scale: true, boundaryGap: ['5%', '5%'] },
      series,
    };
  }

  if (category && Object.keys(category).length) {
    for (const categoryColumns of Object.values<any>(category)) {
      for (const [numericColumn, breakdown] of Object.entries<any>(
        categoryColumns,
      )) {
        const categories: string[] = breakdown.categories ?? [];
        const sums: number[] = breakdown.sum ?? [];
        if (!categories.length || !sums.length) continue;
        return {
          title: { text: String(numericColumn), left: 'center' },
          tooltip: { trigger: 'axis' },
          grid: {
            left: '10%',
            right: '10%',
            bottom: '15%',
            top: '15%',
            containLabel: true,
          },
          xAxis: { type: 'category', data: categories },
          yAxis: { type: 'value', scale: true, boundaryGap: ['5%', '5%'] },
          series: [
            {
              name: String(numericColumn),
              data: sums.map((value) => round(Number(value))),
              type: 'line',
              smooth: true,
            },
          ],
        };
      }
    }
  }

  return null;
}

function escapeHtml(value: any) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function statisticRows(stats: any) {
  const rows = Object.entries<any>(stats.numeric_stats ?? {});
  if (!rows.length) return '';
  const header =
    '<tr><th>Column</th><th>Count</th><th>Mean</th><th>Median</th><th>Min</th><th>Max</th></tr>';
  const body = rows
    .map(
      ([column, value]) =>
        `<tr><td>${escapeHtml(column)}</td><td>${value.count}</td><td>${value.mean}</td><td>${value.median}</td><td>${value.min}</td><td>${value.max}</td></tr>`,
    )
    .join('');
  return `<table>${header}${body}</table>`;
}

function anomalySection(anomalies: any) {
  const entries = Object.entries<any>(anomalies.anomalies ?? {});
  if (!entries.length) {
    return '<p>No outliers were detected by the IQR method.</p>';
  }
  return entries
    .map(([column, value]) => {
      const examples = (value.examples ?? [])
        .map(
          (example: any) =>
            `<li>row ${example.row}: <strong>${escapeHtml(example.value)}</strong> (z=${example.z_score}${example.location ? `, ${escapeHtml(JSON.stringify(example.location))}` : ''})</li>`,
        )
        .join('');
      return `<h3>${escapeHtml(column)}</h3><p>IQR fences: ${value.lower_fence} … ${value.upper_fence}. Detected ${value.count} outlier value(s).</p><ul>${examples}</ul>`;
    })
    .join('');
}

function buildDeepNarrative(
  rows: Row[],
  numericColumns: string[],
  stats: any,
  anomalies: any,
  language: string,
) {
  const lines: string[] = [];
  lines.push(
    `The dataset contains **${rows.length} rows** and **${columnsOf(rows).length} columns**. ` +
      `Numeric measures: ${numericColumns.length ? numericColumns.map((c) => `\`${c}\``).join(', ') : 'none detected'}.`,
  );
  if (numericColumns.length) {
    const highlights = numericColumns
      .map((column) => {
        const value = stats.numeric_stats[column];
        if (!value) return null;
        return `- **${column}**: mean ${value.mean}, median ${value.median}, range ${value.min} – ${value.max}`;
      })
      .filter(Boolean)
      .join('\n');
    lines.push(`### Numeric measures\n${highlights}`);
  }
  const anomalyEntries = Object.entries<any>(anomalies.anomalies ?? {});
  lines.push(
    anomalyEntries.length
      ? `### Outlier review\n${anomalyEntries
          .map(
            ([column, value]) =>
              `- **${column}**: ${value.count} value(s) outside the IQR fences (${value.lower_fence} … ${value.upper_fence}).`,
          )
          .join('\n')}`
      : '### Outlier review\nNo IQR outliers were detected.',
  );
  lines.push(
    '### Data quality\n' +
      'Parallel work should verify that missing values were handled consistently and that identifier columns were excluded from chart measures. ' +
      'The chart uses pre-aggregated values, so every plotted number is traceable to the uploaded data.',
  );
  lines.push(
    `Report language: ${language}. All figures above were computed deterministically from the uploaded file.`,
  );
  return lines.join('\n\n');
}

function buildHtmlReport(
  title: string,
  markdown: string,
  chart: any,
  stats: any,
  anomalies: any,
) {
  const chartJson = JSON.stringify(chart ?? {}).replace(/</g, '\\u003c');
  const htmlBody = marked.parse(markdown, { async: false });
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(title)}</title>
<script src="https://cdn.jsdelivr.net/npm/echarts@5.5.0/dist/echarts.min.js"></script>
<style>
  :root { color-scheme: light; }
  body { margin: 0; padding: 24px; font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; color: #212529; background: #fff; }
  h1 { font-size: 1.7rem; margin: 0 0 1rem; }
  h2 { font-size: 1.35rem; margin: 1.6rem 0 .6rem; border-bottom: 1px solid #dee2e6; padding-bottom: .25rem; }
  h3 { font-size: 1.1rem; margin: 1.2rem 0 .5rem; }
  p, li { line-height: 1.55; }
  code { background: #f1f3f5; border-radius: 4px; padding: .1rem .3rem; }
  pre { background: #212529; color: #f8f9fa; padding: .75rem; border-radius: 6px; overflow-x: auto; }
  pre code { background: transparent; color: inherit; padding: 0; }
  table { border-collapse: collapse; width: 100%; margin: .75rem 0; font-size: .9rem; }
  th, td { border: 1px solid #dee2e6; padding: .35rem .5rem; text-align: left; }
  th { background: #f8f9fa; }
  blockquote { border-left: 3px solid #adb5bd; margin: .75rem 0; padding: .25rem .75rem; color: #495057; }
  #chart { width: 100%; height: 430px; margin: 1rem 0 1.5rem; }
  .muted { color: #6c757d; font-size: .9rem; }
</style>
</head>
<body>
<h1>${escapeHtml(title)}</h1>
${chart ? '<div id="chart"></div>' : '<p class="muted">No chart could be produced from this dataset.</p>'}
${htmlBody}
<h2>Numeric summaries</h2>
${statisticRows(stats)}
<h2>Anomalies</h2>
${anomalySection(anomalies)}
<script>
  (function () {
    var option = ${chartJson};
    if (!option || !option.series || !window.echarts) return;
    var node = document.getElementById('chart');
    if (!node) return;
    var chart = echarts.init(node);
    chart.setOption(option);
    window.addEventListener('resize', function () { chart.resize(); });
  })();
</script>
</body>
</html>`;
}

@Injectable()
export class DataAnalysisService {
  private readonly logger = new Logger('DataAnalysis');
  private readonly cache = new Map<string, string>();

  constructor(private readonly llm: LlmService) {}

  private parseFile(file: any): Promise<Row[]> {
    const originalName = String(file?.originalname ?? 'upload');
    const extension = extname(originalName).toLowerCase();
    if (!ACCEPTED_EXTENSIONS.has(extension)) {
      throw new BadRequestException(
        `Unsupported file type "${extension || 'unknown'}". Supported: ${Array.from(ACCEPTED_EXTENSIONS).join(', ')}`,
      );
    }

    const buffer: Buffer = file.buffer;
    let rows: Row[] = [];

    if (extension === '.csv' || extension === '.tsv') {
      const text = buffer.toString('utf8');
      const parsed = Papa.parse<Row>(text, {
        header: true,
        skipEmptyLines: 'greedy',
        delimiter: extension === '.tsv' ? '\t' : undefined,
      });
      rows = parsed.data;
    } else if (extension === '.xls' || extension === '.xlsx') {
      const workbook = XLSX.read(buffer, { type: 'buffer', cellDates: true });
      const firstSheet = workbook.SheetNames[0];
      if (!firstSheet)
        throw new BadRequestException('The workbook has no sheets.');
      rows = XLSX.utils.sheet_to_json<Row>(workbook.Sheets[firstSheet], {
        defval: null,
        raw: true,
      });
    } else if (extension === '.json') {
      const parsed = JSON.parse(buffer.toString('utf8'));
      if (Array.isArray(parsed)) rows = asRecords(parsed);
      else if (parsed && typeof parsed === 'object') {
        rows = findLargestRecordArray(parsed);
        if (!rows.length) rows = asRecords(parsed);
      }
    } else if (extension === '.jsonl' || extension === '.ndjson') {
      rows = buffer
        .toString('utf8')
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => JSON.parse(line))
        .filter((row) => row && typeof row === 'object');
    } else if (extension === '.xml') {
      const parser = new XMLParser({
        ignoreAttributes: false,
        attributeNamePrefix: '',
      });
      const parsed = parser.parse(buffer.toString('utf8'));
      rows = findLargestRecordArray(parsed);
    } else if (extension === '.html' || extension === '.htm') {
      const $ = cheerio.load(buffer.toString('utf8'));
      let best: Row[] = [];
      $('table').each((_, table) => {
        const tableRows: Row[] = [];
        const headerCells = $(table)
          .find('tr')
          .first()
          .find('th,td')
          .map((__, cell) => $(cell).text().trim())
          .get();
        $(table)
          .find('tr')
          .slice(1)
          .each((__, row) => {
            const cells = $(row)
              .find('td,th')
              .map((___, cell) => $(cell).text().trim())
              .get();
            if (!cells.length) return;
            const record: Row = {};
            cells.forEach((cell, index) => {
              record[headerCells[index] || `Column ${index + 1}`] = cell;
            });
            tableRows.push(record);
          });
        if (tableRows.length > best.length) best = tableRows;
      });
      rows = best;
    }

    rows = normalizeRecords(rows);
    if (!rows.length) {
      throw new BadRequestException(
        'No tabular records were found in the uploaded file.',
      );
    }
    return Promise.resolve(rows);
  }

  private fillMissing(rows: Row[]) {
    const columns = columnsOf(rows);
    for (const row of rows) {
      for (const column of columns) {
        if (row[column] === null || row[column] === undefined) row[column] = 0;
      }
    }
  }

  private async buildNarrative(
    rows: Row[],
    numericColumns: string[],
    stats: any,
    anomalies: any,
    aggregated: any,
    language: string,
    deep: boolean,
  ): Promise<string> {
    if (!this.llm.configured) {
      return buildDeepNarrative(
        rows,
        numericColumns,
        stats,
        anomalies,
        language,
      );
    }

    const sampleRows = rows.slice(0, 50);
    const system = deep
      ? `You are a senior data analyst writing a deep analysis report. ` +
        `Write the narrative and headings in the same language as the dataset's column names and text values. ` +
        `Use ONLY the supplied figures; never invent numbers. Preserve column names exactly. ` +
        `Return Markdown only (no code fences, no JSON). Include: background, key findings, trends, ` +
        `comparative analysis, anomaly interpretation, data-quality notes and concrete recommendations.`
      : `You write restrained, factual data analysis reports. ` +
        `Write the narrative and headings in the same language as the dataset's column names and text values. ` +
        `Use ONLY the supplied figures; never invent, recompute or round them differently. Preserve column names. ` +
        `Return Markdown only (no code fences, no JSON). Do not output a top-level title. Use ### subsections.`;

    const user =
      `Dataset language: ${language}\n` +
      `Rows: ${rows.length}, columns: ${columnsOf(rows).length}\n` +
      `Numeric columns: ${numericColumns.join(', ') || 'none'}\n\n` +
      `Statistics:\n${JSON.stringify(stats)}\n\n` +
      `Anomalies:\n${JSON.stringify(anomalies)}\n\n` +
      `Aggregated data for charting:\n${JSON.stringify(aggregated)}\n\n` +
      `Sample rows (first ${sampleRows.length}):\n${JSON.stringify(sampleRows)}`;

    try {
      return await this.llm.chat(
        [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
        0,
        2,
      );
    } catch (error) {
      this.logger.warn(
        `LLM analysis failed, using deterministic report: ${(error as Error).message}`,
      );
      return buildDeepNarrative(
        rows,
        numericColumns,
        stats,
        anomalies,
        language,
      );
    }
  }

  async analyze(file: any, deep: boolean) {
    if (!file?.buffer?.length) {
      throw new BadRequestException('Missing multipart field "file".');
    }
    if (file.size > 50 * 1024 * 1024) {
      throw new BadRequestException(
        'The uploaded file exceeds the 50 MB limit.',
      );
    }

    const cacheKey =
      createHash('sha256').update(file.buffer).digest('hex') +
      (deep ? ':deep' : ':normal');
    const cached = this.cache.get(cacheKey);
    if (cached) return { html: cached };

    const rows = await this.parseFile(file);
    this.fillMissing(rows);

    const columns = columnsOf(rows);
    const timeInfo = detectTimeColumns(columns);
    const numericColumns = chartNumericColumns(rows, columns);
    const categoryColumns = detectCategoryColumns(rows, columns, timeInfo);
    const language = detectReportLanguage(rows);

    const stats = computeStatistics(rows, numericColumns);
    const anomalies = detectAnomalies(rows, numericColumns);
    const aggregated = aggregateForCharting(
      rows,
      numericColumns,
      timeInfo,
      categoryColumns,
      language,
    );
    const chart = buildDeterministicChart(aggregated, anomalies);
    const narrative = await this.buildNarrative(
      rows,
      numericColumns,
      stats,
      anomalies,
      aggregated,
      language,
      deep,
    );

    const title = deep
      ? 'Data Analysis Report — Deep Analysis'
      : 'Data Analysis Report';
    const markdown = [
      `## Overview`,
      `The uploaded dataset contains **${rows.length} rows** and **${columns.length} columns**.`,
      '',
      `## Analysis`,
      narrative,
    ].join('\n');

    const html = buildHtmlReport(title, markdown, chart, stats, anomalies);
    this.cache.set(cacheKey, html);
    return { html };
  }
}
