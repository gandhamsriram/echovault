import { useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import { AlertCircle, Loader2, Search } from 'lucide-react';
import { cn } from '../../utils/helpers';

const MAX_PREVIEW_ROWS = 200;
const MAX_PREVIEW_COLS = 30;

interface SpreadsheetPreviewProps {
  blob: Blob;
  fileName: string | null;
  initialSheet?: string | null;
}

export function SpreadsheetPreview({ blob, fileName, initialSheet }: SpreadsheetPreviewProps) {
  const [workbook, setWorkbook] = useState<XLSX.WorkBook | null>(null);
  const [activeSheet, setActiveSheet] = useState<string>('');
  const [filter, setFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setWorkbook(null);
    setFilter('');

    const parse = async () => {
      try {
        const buffer = await blob.arrayBuffer();
        const isCsv = (fileName ?? '').toLowerCase().endsWith('.csv');
        const wb = isCsv
          ? XLSX.read(new TextDecoder('utf-8').decode(buffer), { type: 'string' })
          : XLSX.read(buffer, { type: 'array' });

        if (!wb.SheetNames || wb.SheetNames.length === 0) {
          throw new Error('No sheets found in this spreadsheet.');
        }

        if (active) {
          setWorkbook(wb);
          const matchedSheet = initialSheet
            ? wb.SheetNames.find(
                (n) => n.trim().toLowerCase() === initialSheet.trim().toLowerCase(),
              )
            : undefined;
          setActiveSheet(matchedSheet ?? wb.SheetNames[0]);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to parse spreadsheet.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    void parse();
    return () => {
      active = false;
    };
  }, [blob, fileName, initialSheet]);

  const sheetData = useMemo(() => {
    if (!workbook || !activeSheet) return { headers: [], rows: [], truncated: false, totalRows: 0 };
    const ws = workbook.Sheets[activeSheet];
    if (!ws) return { headers: [], rows: [], truncated: false, totalRows: 0 };

    const raw = XLSX.utils.sheet_to_json<Array<string | number | boolean | null>>(ws, {
      header: 1,
      defval: '',
      blankrows: false,
    });

    const totalRows = raw.length;
    const cappedRows = raw.slice(0, MAX_PREVIEW_ROWS + 1);
    const maxCols = Math.min(
      MAX_PREVIEW_COLS,
      cappedRows.reduce((m, r) => Math.max(m, r.length), 0),
    );

    const headers = Array.from({ length: maxCols }, (_, i) => {
      const val = cappedRows[0]?.[i];
      return val !== undefined && String(val).trim() !== '' ? String(val) : `Col ${i + 1}`;
    });

    const bodyRows = cappedRows.slice(1).map((r) =>
      Array.from({ length: maxCols }, (_, i) => String(r[i] ?? '')),
    );

    const q = filter.trim().toLowerCase();
    const filteredRows = q
      ? bodyRows.filter((row) => row.some((cell) => cell.toLowerCase().includes(q)))
      : bodyRows;

    return {
      headers,
      rows: filteredRows,
      truncated: totalRows > MAX_PREVIEW_ROWS + 1 || (raw[0]?.length ?? 0) > MAX_PREVIEW_COLS,
      totalRows: Math.max(0, totalRows - 1),
    };
  }, [workbook, activeSheet, filter]);

  if (loading) {
    return (
      <div className="flex h-52 items-center justify-center gap-2 text-xs text-[#666B63]">
        <Loader2 className="h-4 w-4 animate-spin text-[#879B83]" />
        Parsing spreadsheet…
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex h-44 flex-col items-center justify-center px-4 text-center text-xs text-[#9B3D3D]">
        <AlertCircle className="mb-1.5 h-4 w-4" />
        {error}
      </div>
    );
  }

  if (!workbook) return null;

  return (
    <div className="flex flex-col bg-white">
      {/* Sheet Tabs & Table Filter */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EAE9E3] bg-[#F3F2EE]/50 px-3 py-2">
        <div className="flex flex-wrap items-center gap-1">
          {workbook.SheetNames.map((name) => (
            <button
              key={name}
              type="button"
              onClick={() => setActiveSheet(name)}
              className={cn(
                'rounded px-2.5 py-1 text-[11px] font-medium transition cursor-pointer',
                activeSheet === name
                  ? 'bg-[#879B83] text-white'
                  : 'text-[#666B63] hover:bg-white hover:text-[#252923]',
              )}
            >
              {name}
            </button>
          ))}
        </div>

        <div className="relative w-36 sm:w-44">
          <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-[#8C9088]" />
          <input
            type="text"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter rows…"
            className="h-7 w-full rounded border border-[#EAE9E3] bg-white pl-6.5 pr-2 text-[11px] text-[#252923] placeholder-[#8C9088] focus:border-[#879B83] focus:outline-none"
          />
        </div>
      </div>

      {/* Scrollable Table */}
      {sheetData.headers.length === 0 ? (
        <div className="py-10 text-center text-xs text-[#8C9088]">This sheet is empty.</div>
      ) : (
        <div className="max-h-72 overflow-auto">
          <table className="w-full border-collapse text-left text-[12px]">
            <thead className="sticky top-0 bg-[#FAF9F6] text-[11px] font-semibold text-[#252923]">
              <tr>
                {sheetData.headers.map((header, idx) => (
                  <th
                    key={idx}
                    className="whitespace-nowrap border-b border-r border-[#EAE9E3] px-3 py-2 last:border-r-0"
                  >
                    {header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAE9E3]">
              {sheetData.rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={sheetData.headers.length}
                    className="px-3 py-6 text-center text-xs text-[#8C9088]"
                  >
                    No matching rows.
                  </td>
                </tr>
              ) : (
                sheetData.rows.map((row, rIdx) => (
                  <tr key={rIdx} className="hover:bg-[#FAF9F6]">
                    {row.map((cell, cIdx) => (
                      <td
                        key={cIdx}
                        className="whitespace-nowrap border-r border-[#EAE9E3] px-3 py-1.5 text-[#666B63] tabular-nums last:border-r-0"
                      >
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Footer Info */}
      <div className="flex items-center justify-between border-t border-[#EAE9E3] bg-[#FAF9F6] px-3 py-1.5 text-[11px] text-[#8C9088] tabular-nums">
        <span>
          Showing {sheetData.rows.length} of {sheetData.totalRows} rows
        </span>
        {sheetData.truncated && (
          <span>Preview capped at {MAX_PREVIEW_ROWS} rows × {MAX_PREVIEW_COLS} cols</span>
        )}
      </div>
    </div>
  );
}
