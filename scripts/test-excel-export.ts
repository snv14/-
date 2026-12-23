import assert from 'node:assert/strict';
import { unzipSync, strFromU8 } from 'fflate';
import { createExcelBlob, recordsToRows } from '../src/lib/excel';

const blob = await createExcelBlob([
  {
    name: 'المشتريات اليومية',
    rows: [['#', 'التاريخ', 'المبلغ (دج)'], [1, '2026-12-23', 1500], ['', 'المجموع الكلي', 1500]],
    widths: [6, 16, 18],
    rightToLeft: true,
  },
  { name: 'العمليات', rows: recordsToRows([{ المحل: 'A & <B>', المبلغ: 250, الملاحظات: undefined }]) },
]);

const files = unzipSync(new Uint8Array(await blob.arrayBuffer()));
const read = (p: string) => strFromU8(files[p]);
const all = Object.keys(files).filter((p) => p.endsWith('.xml')).map(read).join('\n');

assert.match(read('xl/workbook.xml'), /المشتريات اليومية/);
assert.match(read('xl/workbook.xml'), /العمليات/);
assert.match(read('xl/worksheets/sheet1.xml'), /rightToLeft="(1|true)"/);
assert.match(read('xl/worksheets/sheet1.xml'), /<v>1500<\/v>/, 'amounts must stay numeric');
assert.match(all, /المجموع الكلي/);
assert.match(all, /A &amp; &lt;B(>|&gt;)/, 'text must be XML-escaped');

console.log('PASS: Excel export writes Arabic sheets, RTL view, numeric amounts and escaped text.');
