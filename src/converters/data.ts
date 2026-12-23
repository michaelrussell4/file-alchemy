import yaml from 'js-yaml';
import * as XLSX from 'xlsx';
import type { DataFormat } from '../utils/detectFormat';

export type ScalarValue = string | number | boolean | null;
export interface TabularData {
  columns: string[];
  rows: Record<string, ScalarValue>[];
}

export interface DataConvertOptions {
  tableName?: string;
  sheetName?: string;
}

export interface DataConvertOutput {
  format: DataFormat;
  mime: string;
  extension: string;
  text?: string;
  bytes?: Uint8Array;
  table: TabularData;
}

const FORMAT_META: Record<DataFormat, { mime: string; extension: string }> = {
  csv: { mime: 'text/csv;charset=utf-8', extension: 'csv' },
  tsv: { mime: 'text/tab-separated-values;charset=utf-8', extension: 'tsv' },
  json: { mime: 'application/json;charset=utf-8', extension: 'json' },
  yaml: { mime: 'application/x-yaml;charset=utf-8', extension: 'yaml' },
  xml: { mime: 'application/xml;charset=utf-8', extension: 'xml' },
  xlsx: {
    mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    extension: 'xlsx',
  },
  'md-table': { mime: 'text/markdown;charset=utf-8', extension: 'md' },
  sql: { mime: 'application/sql;charset=utf-8', extension: 'sql' },
};

// --- Delimited (CSV / TSV) ---

function parseDelimited(input: string, delimiter: string): TabularData {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  const src = input.replace(/^\uFEFF/, '');

  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"' && field.length === 0) {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (src[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  const nonEmpty = rows.filter((r) => !(r.length === 1 && r[0].trim() === ''));
  if (nonEmpty.length === 0) return { columns: [], rows: [] };

  const columns = nonEmpty[0].map((c, idx) => c.trim() || `col_${idx + 1}`);
  const records = nonEmpty.slice(1).map((r) => {
    const rec: Record<string, ScalarValue> = {};
    columns.forEach((col, idx) => {
      rec[col] = coerceScalar(r[idx] ?? '');
    });
    return rec;
  });

  return { columns, rows: records };
}

function escapeDelimitedField(val: ScalarValue, delimiter: string): string {
  const s = val === null || val === undefined ? '' : String(val);
  if (s.includes(delimiter) || s.includes('"') || s.includes('\n') || s.includes('\r')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function serializeDelimited(table: TabularData, delimiter: string): string {
  if (table.columns.length === 0) return '';
  const header = table.columns.map((c) => escapeDelimitedField(c, delimiter)).join(delimiter);
  const body = table.rows.map((row) =>
    table.columns.map((c) => escapeDelimitedField(row[c] ?? null, delimiter)).join(delimiter),
  );
  return [header, ...body].join('\n');
}

function coerceScalar(raw: string): ScalarValue {
  const t = raw.trim();
  if (t === '') return '';
  if (t === 'null' || t === 'NULL') return null;
  if (t === 'true') return true;
  if (t === 'false') return false;
  if (/^-?\d+(\.\d+)?$/.test(t) && !/^0\d+/.test(t)) {
    const n = Number(t);
    if (Number.isFinite(n)) return n;
  }
  return raw;
}

function normalizeObjectArray(data: unknown): TabularData {
  let list: unknown[];
  if (Array.isArray(data)) {
    list = data;
  } else if (data && typeof data === 'object') {
    const obj = data as Record<string, unknown>;
    const firstArray = Object.values(obj).find((v) => Array.isArray(v));
    if (Array.isArray(firstArray)) {
      list = firstArray;
    } else {
      list = [obj];
    }
  } else {
    throw new Error('Expected a list of records or an object.');
  }

  if (list.length === 0) return { columns: [], rows: [] };

  // Handle array-of-arrays (first row as headers)
  if (Array.isArray(list[0])) {
    const headerRow = (list[0] as unknown[]).map((c, idx) => String(c ?? `col_${idx + 1}`));
    const rows = list.slice(1).map((r) => {
      const arr = Array.isArray(r) ? r : [];
      const rec: Record<string, ScalarValue> = {};
      headerRow.forEach((col, idx) => {
        rec[col] = toScalar(arr[idx]);
      });
      return rec;
    });
    return { columns: headerRow, rows };
  }

  const colSet = new Set<string>();
  const normalizedRows: Record<string, ScalarValue>[] = [];

  for (const item of list) {
    if (item && typeof item === 'object' && !Array.isArray(item)) {
      const rec: Record<string, ScalarValue> = {};
      for (const [k, v] of Object.entries(item as Record<string, unknown>)) {
        colSet.add(k);
        rec[k] = toScalar(v);
      }
      normalizedRows.push(rec);
    } else {
      colSet.add('value');
      normalizedRows.push({ value: toScalar(item) });
    }
  }

  const columns = Array.from(colSet);
  const rows = normalizedRows.map((r) => {
    const full: Record<string, ScalarValue> = {};
    columns.forEach((c) => {
      full[c] = c in r ? r[c] : null;
    });
    return full;
  });
  return { columns, rows };
}

function toScalar(v: unknown): ScalarValue {
  if (v === null || v === undefined) return null;
  if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') return v;
  return JSON.stringify(v);
}

// --- XML (pure TS, works in both browser and Node tests) ---

function escapeXmlValue(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function unescapeXmlValue(s: string): string {
  return s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');
}

function sanitizeXmlTag(name: string): string {
  const cleaned = name.trim().replace(/[^A-Za-z0-9_.-]/g, '_');
  if (!cleaned) return 'field';
  return /^[A-Za-z_]/.test(cleaned) ? cleaned : `f_${cleaned}`;
}

function parseXml(input: string): TabularData {
  const cleaned = input
    .replace(/<\?xml[\s\S]*?\?>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .trim();

  if (!cleaned) return { columns: [], rows: [] };

  // Find repeated row-like tags (<row>, <record>, <item>, or direct children of root)
  const rootMatch = cleaned.match(/^<([A-Za-z_][\w.-]*)(?:\s[^>]*)?>([\s\S]*)<\/\1>\s*$/);
  const inner = rootMatch ? rootMatch[2] : cleaned;

  const rowBlocks: Record<string, ScalarValue>[] = [];
  const rowRegex = /<([A-Za-z_][\w.-]*)(?:\s[^>]*)?>([\s\S]*?)<\/\1>/g;
  let m: RegExpExecArray | null;
  while ((m = rowRegex.exec(inner)) !== null) {
    const body = m[2];
    const rec: Record<string, ScalarValue> = {};
    const fieldRegex = /<([A-Za-z_][\w.-]*)(?:\s[^>]*)?(?:\/>|>([\s\S]*?)<\/\1>)/g;
    let fm: RegExpExecArray | null;
    let foundFields = false;
    while ((fm = fieldRegex.exec(body)) !== null) {
      foundFields = true;
      const key = fm[1];
      const val = fm[2] === undefined ? '' : unescapeXmlValue(fm[2].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1'));
      rec[key] = coerceScalar(val);
    }
    if (foundFields) {
      rowBlocks.push(rec);
    } else {
      rowBlocks.push({ [m[1]]: coerceScalar(unescapeXmlValue(body.trim())) });
    }
  }

  return normalizeObjectArray(rowBlocks);
}

function serializeXml(table: TabularData, rootTag = 'records', rowTag = 'record'): string {
  const lines = ['<?xml version="1.0" encoding="UTF-8"?>', `<${rootTag}>`];
  for (const row of table.rows) {
    lines.push(`  <${rowTag}>`);
    for (const col of table.columns) {
      const tag = sanitizeXmlTag(col);
      const val = row[col];
      if (val === null || val === undefined) {
        lines.push(`    <${tag} />`);
      } else {
        lines.push(`    <${tag}>${escapeXmlValue(String(val))}</${tag}>`);
      }
    }
    lines.push(`  </${rowTag}>`);
  }
  lines.push(`</${rootTag}>`);
  return lines.join('\n');
}

// --- Markdown Table ---

function parseMarkdownTable(input: string): TabularData {
  const lines = input
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.includes('|'));

  if (lines.length < 2) return { columns: [], rows: [] };

  const splitRow = (line: string) =>
    line
      .replace(/^\|/, '')
      .replace(/\|$/, '')
      .split('|')
      .map((c) => c.trim().replace(/\\\|/g, '|'));

  const columns = splitRow(lines[0]).map((c, idx) => c || `col_${idx + 1}`);
  const dataLines = lines.slice(1).filter((l) => {
    const cells = splitRow(l);
    return !cells.every((c) => /^:?-{2,}:?$/.test(c));
  });

  const rows = dataLines.map((line) => {
    const cells = splitRow(line);
    const rec: Record<string, ScalarValue> = {};
    columns.forEach((col, idx) => {
      rec[col] = coerceScalar(cells[idx] ?? '');
    });
    return rec;
  });

  return { columns, rows };
}

function serializeMarkdownTable(table: TabularData): string {
  if (table.columns.length === 0) return '';
  const esc = (v: ScalarValue) =>
    (v === null || v === undefined ? '' : String(v)).replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
  const head = `| ${table.columns.map(esc).join(' | ')} |`;
  const sep = `| ${table.columns.map(() => '---').join(' | ')} |`;
  const body = table.rows.map((row) => `| ${table.columns.map((c) => esc(row[c] ?? null)).join(' | ')} |`);
  return [head, sep, ...body].join('\n');
}

// --- SQL INSERT ---

export function sanitizeSqlIdentifier(name: string): string {
  const cleaned = name.trim().replace(/[^A-Za-z0-9_]/g, '_');
  if (!cleaned) return 'records';
  return /^[0-9]/.test(cleaned) ? `t_${cleaned}` : cleaned;
}

function splitSqlValues(valuesClause: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuote = false;
  for (let i = 0; i < valuesClause.length; i++) {
    const ch = valuesClause[i];
    if (inQuote) {
      if (ch === "'") {
        if (valuesClause[i + 1] === "'") {
          cur += "''";
          i++;
        } else {
          inQuote = false;
          cur += ch;
        }
      } else {
        cur += ch;
      }
      continue;
    }
    if (ch === "'") {
      inQuote = true;
      cur += ch;
    } else if (ch === ',') {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  if (cur.trim().length > 0) out.push(cur.trim());
  return out;
}

function parseSqlToken(token: string): ScalarValue {
  const t = token.trim();
  if (/^null$/i.test(t)) return null;
  if (/^true$/i.test(t)) return true;
  if (/^false$/i.test(t)) return false;
  if (t.startsWith("'") && t.endsWith("'")) {
    return t.slice(1, -1).replace(/''/g, "'");
  }
  if (/^-?\d+(\.\d+)?$/.test(t)) {
    const n = Number(t);
    if (Number.isFinite(n)) return n;
  }
  return t;
}

function parseSqlInserts(input: string): TabularData {
  const stmtRegex = /INSERT\s+INTO\s+[`"]?([\w.]+)[`"]?\s*\(([^)]+)\)\s*VALUES\s*\(([\s\S]*?)\)\s*;/gi;
  const colSet = new Set<string>();
  const rows: Record<string, ScalarValue>[] = [];
  let m: RegExpExecArray | null;

  while ((m = stmtRegex.exec(input)) !== null) {
    const cols = m[2].split(',').map((c) => c.trim().replace(/^[`"]|[`"]$/g, ''));
    const vals = splitSqlValues(m[3]).map(parseSqlToken);
    const rec: Record<string, ScalarValue> = {};
    cols.forEach((col, idx) => {
      colSet.add(col);
      rec[col] = vals[idx] ?? null;
    });
    rows.push(rec);
  }

  return normalizeObjectArray(rows);
}

function formatSqlValue(v: ScalarValue): string {
  if (v === null || v === undefined) return 'NULL';
  if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
  if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  return `'${String(v).replace(/'/g, "''")}'`;
}

function serializeSqlInserts(table: TabularData, tableName = 'records'): string {
  const safeTable = sanitizeSqlIdentifier(tableName);
  if (table.columns.length === 0 || table.rows.length === 0) {
    return `-- No rows to export for table ${safeTable}`;
  }
  const cols = table.columns.map((c) => sanitizeSqlIdentifier(c)).join(', ');
  return table.rows
    .map((row) => {
      const vals = table.columns.map((c) => formatSqlValue(row[c] ?? null)).join(', ');
      return `INSERT INTO ${safeTable} (${cols}) VALUES (${vals});`;
    })
    .join('\n');
}

// --- Public API ---

export function parseData(input: string | Uint8Array | ArrayBuffer, format: DataFormat): TabularData {
  if (format === 'xlsx') {
    const data =
      input instanceof Uint8Array
        ? input
        : input instanceof ArrayBuffer
          ? new Uint8Array(input)
          : new TextEncoder().encode(input);
    const wb = XLSX.read(data, { type: 'array' });
    const firstSheet = wb.SheetNames[0];
    if (!firstSheet) return { columns: [], rows: [] };
    const ws = wb.Sheets[firstSheet];
    const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: null });
    return normalizeObjectArray(json);
  }

  const text =
    typeof input === 'string'
      ? input
      : new TextDecoder().decode(input instanceof ArrayBuffer ? new Uint8Array(input) : input);

  switch (format) {
    case 'csv':
      return parseDelimited(text, ',');
    case 'tsv':
      return parseDelimited(text, '\t');
    case 'json':
      return normalizeObjectArray(JSON.parse(text));
    case 'yaml':
      return normalizeObjectArray(yaml.load(text));
    case 'xml':
      return parseXml(text);
    case 'md-table':
      return parseMarkdownTable(text);
    case 'sql':
      return parseSqlInserts(text);
  }
}

export function serializeData(
  table: TabularData,
  format: DataFormat,
  options: DataConvertOptions = {},
): DataConvertOutput {
  const meta = FORMAT_META[format];

  if (format === 'xlsx') {
    const ws = XLSX.utils.json_to_sheet(table.rows, { header: table.columns });
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, options.sheetName?.trim() || 'Sheet1');
    const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
    return {
      format,
      mime: meta.mime,
      extension: meta.extension,
      bytes: new Uint8Array(out),
      table,
    };
  }

  let text = '';
  switch (format) {
    case 'csv':
      text = serializeDelimited(table, ',');
      break;
    case 'tsv':
      text = serializeDelimited(table, '\t');
      break;
    case 'json':
      text = JSON.stringify(table.rows, null, 2);
      break;
    case 'yaml':
      text = yaml.dump(table.rows, { indent: 2, lineWidth: 100 });
      break;
    case 'xml':
      text = serializeXml(table);
      break;
    case 'md-table':
      text = serializeMarkdownTable(table);
      break;
    case 'sql':
      text = serializeSqlInserts(table, options.tableName || 'records');
      break;
  }

  return {
    format,
    mime: meta.mime,
    extension: meta.extension,
    text,
    table,
  };
}

export function convertData(
  input: string | Uint8Array | ArrayBuffer,
  fromFormat: DataFormat,
  toFormat: DataFormat,
  options: DataConvertOptions = {},
): DataConvertOutput {
  const table = parseData(input, fromFormat);
  return serializeData(table, toFormat, options);
}
