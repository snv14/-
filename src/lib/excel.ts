import writeXlsxFile, { type SheetData } from 'write-excel-file/browser';
import { saveFile } from './nativeDevice';

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export type ExcelValue = string | number | null | undefined;

export interface ExcelSheet {
  name: string;
  rows: ExcelValue[][];
  /** Column widths, in characters. */
  widths?: number[];
  rightToLeft?: boolean;
}

/** Turn a list of uniform records into a header row followed by value rows. */
export function recordsToRows(records: Array<Record<string, ExcelValue>>): ExcelValue[][] {
  if (records.length === 0) return [];
  const headers = Object.keys(records[0]);
  return [headers, ...records.map((r) => headers.map((h) => r[h]))];
}

export function createExcelBlob(sheets: ExcelSheet[]): Promise<Blob> {
  return writeXlsxFile(
    sheets.map((s) => ({
      sheet: s.name,
      data: s.rows.map((row) => row.map((v) => (v === undefined || v === '' ? null : v))) as SheetData,
      columns: s.widths?.map((width) => ({ width })),
      rightToLeft: s.rightToLeft,
    }))
  ).toBlob();
}

/** Build an .xlsx workbook on-device and save it. Resolves to false if cancelled. */
export async function downloadExcel(sheets: ExcelSheet[], fileName: string): Promise<boolean> {
  const content = await createExcelBlob(sheets);
  return saveFile(new Blob([content], { type: XLSX_MIME }), fileName);
}
