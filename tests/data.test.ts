import { describe, expect, it } from 'vitest';
import { convertData, parseData, serializeData } from '../src/converters/data';

const SAMPLE_ROWS = [
  { id: 1, name: 'Ada Lovelace', role: 'Architect', score: 98.5, active: true },
  { id: 2, name: "O'Connor, Sam", role: 'Systems Engineer', score: 92, active: false },
  { id: 3, name: 'Grace Hopper', role: 'Compiler Lead', score: 99.2, active: true },
];

const SAMPLE_TABLE = {
  columns: ['id', 'name', 'role', 'score', 'active'],
  rows: SAMPLE_ROWS,
};

describe('data converter round-trips', () => {
  it('round-trips CSV ↔ JSON', () => {
    const csv = serializeData(SAMPLE_TABLE, 'csv').text!;
    const fromCsv = convertData(csv, 'csv', 'json');
    expect(JSON.parse(fromCsv.text!)).toEqual(SAMPLE_ROWS);

    const backToCsv = convertData(fromCsv.text!, 'json', 'csv');
    const reparsed = parseData(backToCsv.text!, 'csv');
    expect(reparsed.rows).toEqual(SAMPLE_ROWS);
  });

  it('round-trips TSV ↔ JSON', () => {
    const tsv = serializeData(SAMPLE_TABLE, 'tsv').text!;
    const back = convertData(tsv, 'tsv', 'json');
    expect(JSON.parse(back.text!)).toEqual(SAMPLE_ROWS);
  });

  it('round-trips YAML ↔ JSON', () => {
    const yaml = serializeData(SAMPLE_TABLE, 'yaml').text!;
    const back = convertData(yaml, 'yaml', 'json');
    expect(JSON.parse(back.text!)).toEqual(SAMPLE_ROWS);
  });

  it('round-trips XML ↔ JSON', () => {
    const xml = serializeData(SAMPLE_TABLE, 'xml').text!;
    expect(xml).toContain('<records>');
    expect(xml).toContain('<record>');
    const back = convertData(xml, 'xml', 'json');
    expect(JSON.parse(back.text!)).toEqual(SAMPLE_ROWS);
  });

  it('round-trips Markdown Table ↔ JSON', () => {
    const md = serializeData(SAMPLE_TABLE, 'md-table').text!;
    expect(md.split('\n')[1]).toContain('---');
    const back = convertData(md, 'md-table', 'json');
    expect(JSON.parse(back.text!)).toEqual(SAMPLE_ROWS);
  });

  it('round-trips SQL INSERT ↔ JSON with escaped quotes and custom table name', () => {
    const sql = serializeData(SAMPLE_TABLE, 'sql', { tableName: 'team_members' }).text!;
    expect(sql).toContain('INSERT INTO team_members');
    expect(sql).toContain("'O''Connor, Sam'");
    const back = convertData(sql, 'sql', 'json');
    expect(JSON.parse(back.text!)).toEqual(SAMPLE_ROWS);
  });

  it('round-trips Excel XLSX binary ↔ JSON', () => {
    const xlsx = serializeData(SAMPLE_TABLE, 'xlsx', { sheetName: 'Team' });
    expect(xlsx.bytes).toBeDefined();
    expect(xlsx.bytes!.byteLength).toBeGreaterThan(100);

    const back = convertData(xlsx.bytes!, 'xlsx', 'json');
    expect(JSON.parse(back.text!)).toEqual(SAMPLE_ROWS);
  });

  it('handles full chain CSV → JSON → YAML → XML → TSV → MD Table → SQL', () => {
    const csv = serializeData(SAMPLE_TABLE, 'csv').text!;
    const json = convertData(csv, 'csv', 'json').text!;
    const yaml = convertData(json, 'json', 'yaml').text!;
    const xml = convertData(yaml, 'yaml', 'xml').text!;
    const tsv = convertData(xml, 'xml', 'tsv').text!;
    const md = convertData(tsv, 'tsv', 'md-table').text!;
    const sql = convertData(md, 'md-table', 'sql', { tableName: 'alchemy_test' }).text!;
    const finalRows = parseData(sql, 'sql').rows;
    expect(finalRows).toEqual(SAMPLE_ROWS);
  });
});
