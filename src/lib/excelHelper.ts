import * as XLSX from 'xlsx';
import { csvSafeCell } from './format';

export interface ParsedWorkbook {
  fileName: string;
  sheetNames: string[];
  sheets: Record<string, Record<string, string | number | boolean | null>[]>;
}

export async function parseExcelFile(file: File): Promise<ParsedWorkbook> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const sheets: ParsedWorkbook['sheets'] = {};
  for (const name of workbook.SheetNames) {
    const ws = workbook.Sheets[name];
    const rows = XLSX.utils.sheet_to_json<Record<string, string | number | boolean | null>>(ws, {
      defval: null,
    });
    sheets[name] = rows;
  }
  return {
    fileName: file.name,
    sheetNames: workbook.SheetNames,
    sheets,
  };
}

export function exportRowsToExcel(
  rows: Record<string, string | number | boolean | null | undefined>[],
  sheetName: string,
  fileName: string
): void {
  const sanitized = rows.map((row) => {
    const clean: Record<string, string | number | boolean> = {};
    for (const [k, v] of Object.entries(row)) {
      if (typeof v === 'number' || typeof v === 'boolean') {
        clean[k] = v;
      } else {
        clean[k] = csvSafeCell(v);
      }
    }
    return clean;
  });
  const ws = XLSX.utils.json_to_sheet(sanitized);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31) || 'Data');
  const safeName = fileName.endsWith('.xlsx') ? fileName : `${fileName}.xlsx`;
  XLSX.writeFile(wb, safeName);
}

export function computeNumericStats(values: number[]) {
  const clean = values.filter((n) => typeof n === 'number' && !Number.isNaN(n) && Number.isFinite(n));
  if (clean.length === 0) {
    return { count: 0, mean: 0, median: 0, min: 0, max: 0, stdDev: 0 };
  }
  const sorted = [...clean].sort((a, b) => a - b);
  const sum = clean.reduce((a, b) => a + b, 0);
  const mean = sum / clean.length;
  const mid = Math.floor(sorted.length / 2);
  const median = sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
  const variance = clean.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0) / clean.length;
  return {
    count: clean.length,
    mean: Number(mean.toFixed(2)),
    median: Number(median.toFixed(2)),
    min: sorted[0],
    max: sorted[sorted.length - 1],
    stdDev: Number(Math.sqrt(variance).toFixed(2)),
  };
}
