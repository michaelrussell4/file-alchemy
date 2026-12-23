import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Code2, Copy, Download, FileSpreadsheet, Table2, Upload } from 'lucide-react';
import { convertData, type TabularData } from '../converters/data';
import { detectFormat, getBaseName, type DataFormat } from '../utils/detectFormat';
import { copyToClipboard, downloadBytes, downloadText } from '../utils/download';

const SAMPLE_CSV = `id,name,role,score,active
1,"Ada Lovelace","Architect",98.5,true
2,"Grace Hopper","Compiler Lead",99.2,true
3,"Alan Turing","Researcher",97.8,false
4,"Margaret Hamilton","Flight Systems",99.9,true`;

const FORMAT_OPTIONS: { id: DataFormat; label: string; ext: string }[] = [
  { id: 'csv', label: 'CSV', ext: '.csv' },
  { id: 'tsv', label: 'TSV', ext: '.tsv' },
  { id: 'json', label: 'JSON', ext: '.json' },
  { id: 'yaml', label: 'YAML', ext: '.yaml' },
  { id: 'xml', label: 'XML', ext: '.xml' },
  { id: 'xlsx', label: 'Excel', ext: '.xlsx' },
  { id: 'md-table', label: 'MD Table', ext: '.md' },
  { id: 'sql', label: 'SQL INSERT', ext: '.sql' },
];

interface DataStudioProps {
  initialFile?: File | null;
  onConsumedInitial?: () => void;
}

export function DataStudio({ initialFile, onConsumedInitial }: DataStudioProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [inputFormat, setInputFormat] = useState<DataFormat>('csv');
  const [outputFormat, setOutputFormat] = useState<DataFormat>('json');
  const [rawInput, setRawInput] = useState<string>(SAMPLE_CSV);
  const [xlsxBytes, setXlsxBytes] = useState<Uint8Array | null>(null);
  const [baseName, setBaseName] = useState('records');
  const [sqlTableName, setSqlTableName] = useState('users');
  const [viewMode, setViewMode] = useState<'table' | 'code'>('table');
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadFile = async (file: File) => {
    setError(null);
    const det = detectFormat(file);
    const fmt = (det.family === 'data' ? det.format : 'csv') as DataFormat;
    setBaseName(getBaseName(file.name) || 'records');
    setInputFormat(fmt);
    if (outputFormat === fmt) {
      setOutputFormat(fmt === 'json' ? 'csv' : 'json');
    }
    try {
      if (fmt === 'xlsx') {
        const buf = new Uint8Array(await file.arrayBuffer());
        setXlsxBytes(buf);
        const preview = convertData(buf, 'xlsx', 'csv');
        setRawInput(preview.text ?? '');
      } else {
        setXlsxBytes(null);
        setRawInput(await file.text());
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read data file.');
    }
  };

  useEffect(() => {
    if (initialFile) {
      void loadFile(initialFile).finally(() => onConsumedInitial?.());
    }
  }, [initialFile]);

  const conversion = useMemo(() => {
    try {
      const source = inputFormat === 'xlsx' && xlsxBytes ? xlsxBytes : rawInput;
      const result = convertData(source, inputFormat, outputFormat, {
        tableName: sqlTableName || 'records',
        sheetName: baseName.slice(0, 31) || 'Sheet1',
      });
      return { result, err: null as string | null };
    } catch (err) {
      return {
        result: null,
        err: err instanceof Error ? err.message : 'Conversion failed. Check input syntax.',
      };
    }
  }, [rawInput, xlsxBytes, inputFormat, outputFormat, sqlTableName, baseName]);

  const activeError = error ?? conversion.err;
  const table: TabularData = conversion.result?.table ?? { columns: [], rows: [] };
  const outputText =
    conversion.result?.text ??
    (outputFormat === 'xlsx' && conversion.result?.bytes
      ? `// Binary Excel (.xlsx) workbook ready — ${conversion.result.bytes.byteLength.toLocaleString()} bytes\n// ${table.rows.length} rows × ${table.columns.length} columns`
      : '');

  const handleDownload = () => {
    if (!conversion.result) return;
    const filename = `${baseName || 'records'}.${conversion.result.extension}`;
    if (conversion.result.bytes) {
      downloadBytes(conversion.result.bytes, filename, conversion.result.mime);
    } else if (conversion.result.text !== undefined) {
      downloadText(conversion.result.text, filename, conversion.result.mime);
    }
  };

  const handleCopy = async () => {
    if (!conversion.result?.text) return;
    if (await copyToClipboard(conversion.result.text)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="lab-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold"
            style={{ backgroundColor: 'rgba(13, 148, 136, 0.14)', color: '#0D9488' }}
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Data &amp; Spreadsheets
          </span>
          <span className="text-xs text-[var(--text-muted)] mono">
            {table.rows.length} rows · {table.columns.length} cols
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileRef}
            type="file"
            accept=".csv,.tsv,.json,.yaml,.yml,.xml,.xlsx,.xls,.sql"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void loadFile(f);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="lab-btn-ghost inline-flex items-center gap-1.5 px-3 py-1.5 text-xs cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            Load File
          </button>
          <button
            type="button"
            onClick={() => void handleCopy()}
            disabled={!conversion.result?.text}
            className="lab-btn-ghost inline-flex items-center gap-1.5 px-3 py-1.5 text-xs cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-[#14B8A6]" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copied' : 'Copy Output'}
          </button>
          <button
            type="button"
            onClick={handleDownload}
            disabled={!conversion.result}
            className="lab-btn-mint inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Download {FORMAT_OPTIONS.find((f) => f.id === outputFormat)?.ext}
          </button>
        </div>
      </div>

      {/* Format selectors */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Source pane */}
        <section className="lab-card p-4 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="data-input-fmt" className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Input Format
            </label>
            <select
              id="data-input-fmt"
              value={inputFormat}
              onChange={(e) => {
                setInputFormat(e.target.value as DataFormat);
                setXlsxBytes(null);
              }}
              className="lab-input text-xs py-1 px-2.5"
            >
              {FORMAT_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label} ({opt.ext})
                </option>
              ))}
            </select>
          </div>

          <textarea
            aria-label="Source data input"
            value={rawInput}
            onChange={(e) => {
              setXlsxBytes(null);
              setRawInput(e.target.value);
            }}
            spellCheck={false}
            placeholder="Paste CSV, TSV, JSON, YAML, XML, Markdown table, or SQL INSERT statements..."
            className="lab-input mono text-xs leading-relaxed min-h-[340px] w-full resize-y"
          />

          {inputFormat === 'xlsx' && xlsxBytes && (
            <p className="text-xs text-[var(--text-muted)]">
              Loaded binary Excel workbook ({xlsxBytes.byteLength.toLocaleString()} bytes). Editing the text switches input to live CSV preview.
            </p>
          )}
        </section>

        {/* Output pane */}
        <section className="lab-card p-4 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {FORMAT_OPTIONS.map((opt) => {
                const active = outputFormat === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setOutputFormat(opt.id)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#0D9488] text-white'
                        : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <div className="inline-flex rounded-lg border border-[var(--border-subtle)] p-0.5 bg-[var(--bg-subtle)]">
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium cursor-pointer ${
                  viewMode === 'table' ? 'bg-[var(--bg-surface)] shadow-sm text-[var(--text-primary)]' : 'text-[var(--text-muted)]'
                }`}
              >
                <Table2 className="w-3 h-3" />
                Table
              </button>
              <button
                type="button"
                onClick={() => setViewMode('code')}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium cursor-pointer ${
                  viewMode === 'code' ? 'bg-[var(--bg-surface)] shadow-sm text-[var(--text-primary)]' : 'text-[var(--text-muted)]'
                }`}
              >
                <Code2 className="w-3 h-3" />
                Raw
              </button>
            </div>
          </div>

          {outputFormat === 'sql' && (
            <div className="flex items-center gap-2">
              <label htmlFor="sql-table-name" className="text-xs font-medium text-[var(--text-secondary)]">
                SQL Table Name:
              </label>
              <input
                id="sql-table-name"
                type="text"
                value={sqlTableName}
                onChange={(e) => setSqlTableName(e.target.value)}
                placeholder="records"
                className="lab-input mono text-xs py-1 px-2.5 w-48"
              />
            </div>
          )}

          {activeError ? (
            <div
              role="alert"
              className="rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300 p-3 text-xs mono"
            >
              {activeError}
            </div>
          ) : viewMode === 'table' ? (
            <div className="overflow-auto rounded-xl border border-[var(--border-subtle)] max-h-[360px]">
              {table.columns.length === 0 ? (
                <div className="p-8 text-center text-xs text-[var(--text-muted)]">No records parsed yet.</div>
              ) : (
                <table className="w-full text-xs border-collapse">
                  <thead className="sticky top-0 bg-[var(--bg-subtle)] z-10">
                    <tr>
                      {table.columns.map((col) => (
                        <th
                          key={col}
                          scope="col"
                          className="text-left font-semibold px-3 py-2 border-b border-[var(--border-subtle)] whitespace-nowrap text-[var(--text-primary)]"
                        >
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {table.rows.slice(0, 200).map((row, idx) => (
                      <tr key={idx} className="hover:bg-[var(--bg-subtle)]/60">
                        {table.columns.map((col) => {
                          const val = row[col];
                          return (
                            <td
                              key={col}
                              className="px-3 py-1.5 border-b border-[var(--border-subtle)] mono whitespace-nowrap text-[var(--text-secondary)]"
                            >
                              {val === null ? (
                                <span className="italic text-[var(--text-muted)]">null</span>
                              ) : typeof val === 'boolean' ? (
                                <span className={val ? 'text-[#0D9488]' : 'text-rose-500'}>{String(val)}</span>
                              ) : (
                                String(val)
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              {table.rows.length > 200 && (
                <div className="px-3 py-2 text-[11px] text-[var(--text-muted)] bg-[var(--bg-subtle)]">
                  Showing first 200 of {table.rows.length} rows (full dataset included in download).
                </div>
              )}
            </div>
          ) : (
            <pre className="lab-subtle rounded-xl p-3 text-xs mono overflow-auto max-h-[360px] min-h-[300px] whitespace-pre-wrap break-all m-0">
              {outputText}
            </pre>
          )}
        </section>
      </div>
    </div>
  );
}
