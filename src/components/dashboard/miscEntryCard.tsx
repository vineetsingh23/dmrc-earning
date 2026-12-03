import { formatRupees } from "../../lib/earningCalculations";
import { parseNumber } from "../../lib/earningColumns";
import { useState,useRef } from 'react';
import type { MiscHistoryEntry } from '../../lib/registerTypes';
import MiscHistoryDialog from './miscHistoryDialog';
import { History } from 'lucide-react';
import {
  entryCountsOnDate,
  isoDateOfText,
  miscColumnIndex,
  runningTotalsOfRows,
  type MiscKind,
} from "../../lib/miscEntries";
import { handleSheetKeyDown } from "../../handlers/sheetKeyboardHandlers";
import {
  
  cardClass,
  cardHeaderClass,
  cardHeadingClass,
  primaryButtonClass,
  tableCellClass,
  tableCellLeftClass,
  tableClass,
  tableHeaderCellClass,
  tableHeaderRowClass,
  tableInputClass,
  tableRowClass,
  tableTotalCellClass,
  tableTotalRowClass,
  tableWrapperClass,
} from "../../globalStyles";
import { PlusIcon, Trash2 } from "lucide-react";

interface MiscEntryCardProps {
  title: string;
  kind: MiscKind;
  history: MiscHistoryEntry[];
  rows: string[][]; // every entry of the ledger: date, name, amount, remark
  rowCount: number;
  selectedDate: string;
  countedTotal: number; // the part counted in cash possession on the selected date
  onCellChange: (
    rowIndex: number,
    columnIndex: number,
    newValue: string,
  ) => void;
  onAddRow: () => void;
  onDeleteRow: (rowIndex: number) => void;
  onRowCommit: (rowIndex: number, originalRow: string[]) => void;
}

export default function MiscEntryCard({
  title,
  kind,
  rows,
  history,
  rowCount,
  selectedDate,
  countedTotal,
  onCellChange,
  onAddRow,
  onDeleteRow,
  onRowCommit,
}: MiscEntryCardProps) {
  const [showHistory, setShowHistory] = useState(false);
  const runningTotals = runningTotalsOfRows(rows, rowCount);
  const amountTotal = rows.reduce(
    (total, row) => total + parseNumber(row?.[miscColumnIndex.amount]),
    0,
  );
  const minimumAdditionalRowCount = 6;
  const showActionColumn = rowCount > minimumAdditionalRowCount;
const originalRowsRef = useRef<Map<number, string[]>>(new Map());

const handleRowFocus = (rowIndex: number) => {
  if (!originalRowsRef.current.has(rowIndex)) {
    originalRowsRef.current.set(
      rowIndex,
      [...(rows[rowIndex] ?? [])]
    );
  }
};

const handleRowBlur = (
  event: React.FocusEvent<HTMLTableRowElement>,
  rowIndex: number
) => {
  // Moving between cells in the same row should not commit.
  const nextTarget = event.relatedTarget;

  if (
    nextTarget instanceof Node &&
    event.currentTarget.contains(nextTarget)
  ) {
    return;
  }

  const originalRow = originalRowsRef.current.get(rowIndex);

  if (originalRow) {
    onRowCommit(rowIndex, originalRow);
    originalRowsRef.current.delete(rowIndex);
  }
};


  // one typed cell; the data-* labels are what the arrow keys use to find the next cell
  const typedCell = (
    rowIndex: number,
    columnIndex: number,
    isNumber = false,
  ) => (
    <td className={`${tableCellClass} min-w-0 py-0 text-left`}>
      {columnIndex === miscColumnIndex.name ||
      columnIndex === miscColumnIndex.remark ? (
        <textarea
          ref={(element) => {
            if (!element) return;
            element.style.height = "auto";
            element.style.height = `${element.scrollHeight}px`;
          }}
          data-grid={kind}
          data-row={rowIndex}
          data-column={columnIndex}
          value={rows[rowIndex]?.[columnIndex] ?? ""}
          rows={1}
          cols={1}
          onFocus={(event) => event.target.select()}
          onChange={(event) => {
            event.currentTarget.style.height = "auto";
            event.currentTarget.style.height = `${event.currentTarget.scrollHeight}px`;
            onCellChange(rowIndex, columnIndex, event.target.value);
          }}
          className={`${tableInputClass} min-w-0 resize-none overflow-hidden`}
        />
      ) : (
        <input
          data-grid={kind}
          data-row={rowIndex}
          data-column={columnIndex}
          value={rows[rowIndex]?.[columnIndex] ?? ""}
          inputMode={isNumber ? "decimal" : "text"}
          onFocus={(event) => event.target.select()}
          onChange={(event) =>
            onCellChange(rowIndex, columnIndex, event.target.value)
          }
          className={`${tableInputClass} min-w-0 ${isNumber ? "text-right" : ""}`}
        />
      )}
    </td>
  );

  const headers = [
    "Date",
    "Equipment or Person Name",
    "Amount",
    "Total Amount",
    "Remarks",
  ];

  return (
    <div className={`${cardClass}`} onKeyDown={handleSheetKeyDown}>
      {/* DMRC Corporate Branding Accent Top Bar */}
      {/* <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-red-600 via-rose-500 to-blue-900 rounded-2xl"></div> */}

      {/* Card Header */}
      <div className={cardHeaderClass}>
  <h2 className={cardHeadingClass}>
    <span className="h-2 w-2 rounded-full bg-danger mr-3"></span>
    {title}
  </h2>

  <div className="flex flex-wrap gap-2">
    <button
      type="button"
      onClick={() => setShowHistory(true)}
      className={primaryButtonClass}
    >
      <History size={16} />
      History
    </button>

    <button
      type="button"
      onClick={onAddRow}
      className={primaryButtonClass}
    >
      <PlusIcon size={18} />
      Add row
    </button>
  </div>
</div>

      {/* Table Section */}
      <div className={`${tableWrapperClass} overflow-hidden`}>
        <table className={`${tableClass} w-full min-w-0 table-fixed`}>
          <colgroup>
            {showActionColumn && <col className="w-[10%]" />}
            <col className={showActionColumn ? "w-[15%]" : "w-[17%]"} />
            <col className={showActionColumn ? "w-[24%]" : "w-[27%]"} />
            <col className={showActionColumn ? "w-[14%]" : "w-[16%]"} />
            <col className={showActionColumn ? "w-[18%]" : "w-[20%]"} />
            <col className={showActionColumn ? "w-[19%]" : "w-[20%]"} />
          </colgroup>
          <thead className={tableHeaderRowClass}>
            <tr>
              {showActionColumn && (
                <th className={`${tableHeaderCellClass} whitespace-nowrap`}>
                  Action
                </th>
              )}
              {headers.map((header) => (
                <th
                  key={header}
                  className={`${tableHeaderCellClass} whitespace-normal wrap-break-word`}
                >
                  {header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: rowCount }, (_, rowIndex) => {
              const isCounted = entryCountsOnDate(rows[rowIndex], selectedDate);
              return (
                <tr
                  key={rowIndex}
                  onFocus={() => handleRowFocus(rowIndex)}
                  onBlur={(event) => handleRowBlur(event, rowIndex)}
                  className={`${tableRowClass}${isCounted ? "" : "bg-inp opacity-50"}`}
                >
                  {showActionColumn && (
                    <td className={`${tableCellClass} text-center`}>
                      {rowIndex >= minimumAdditionalRowCount && (
                        <button
                          type="button"
                          onClick={() => onDeleteRow(rowIndex)}
                          aria-label={`Delete added row ${rowIndex - minimumAdditionalRowCount + 1}`}
                          title="Delete added row"
                          className="inline-flex items-center justify-center rounded-md text-danger transition hover:bg-danger/10"
                        >
                          <Trash2 className="size-5 text-danger-text" aria-hidden="true" />
                        </button>
                      )}
                    </td>
                  )}
                  <td className={`${tableCellClass} min-w-0 py-0 text-left`}>
                    {[
                      miscColumnIndex.date,
                      miscColumnIndex.name,
                      miscColumnIndex.amount,
                      miscColumnIndex.remark,
                    ].some((columnIndex) =>
                      (rows[rowIndex]?.[columnIndex] ?? "").trim(),
                    ) ? (
                      <input
                        type="date"
                        data-grid={kind}
                        data-row={rowIndex}
                        data-column={miscColumnIndex.date}
                        value={
                          isoDateOfText(
                            rows[rowIndex]?.[miscColumnIndex.date] ?? "",
                          ) ?? ""
                        }
                        onChange={(event) =>
                          onCellChange(
                            rowIndex,
                            miscColumnIndex.date,
                            event.target.value,
                          )
                        }
                        className={`${tableInputClass} min-w-0 cursor-pointer text-card-text [color-scheme:light] dark:[color-scheme:dark]`}
                        aria-label={`Date for row ${rowIndex + 1}`}
                      />
                    ) : null}
                  </td>
                  {typedCell(rowIndex, miscColumnIndex.name)}
                  {typedCell(rowIndex, miscColumnIndex.amount, true)}
                  <td className={`${tableCellClass} min-w-0 break-all`}>
                    {runningTotals[rowIndex] === null
                      ? "—"
                      : formatRupees(runningTotals[rowIndex])}
                  </td>
                  {typedCell(rowIndex, miscColumnIndex.remark)}
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className={tableTotalRowClass}>
              {showActionColumn && (
                <td className={tableTotalCellClass} />
              )}
              <td
                className={`${tableCellLeftClass} min-w-0 whitespace-normal wrap-break-words font-bold!`}
                colSpan={2}
              >
                Total
              </td>
              <td className={tableTotalCellClass}>
                {formatRupees(amountTotal)}
              </td>
              <td className={tableTotalCellClass}>
                {formatRupees(amountTotal)}
              </td>
              <td className={tableTotalCellClass} />
            </tr>
          </tfoot>
        </table>
      </div>

      {/* Footer Info Notice */}
      <div className="mt-2 flex items-center justify-between  px-6 py-3 text-xs">
        <span className="text-table-text">
          {kind === "miscDebit" ? (
            <span>
              Counted in cash possession up to this date (deposited as extra) :{" "}
              <span className="font-bold">{formatRupees(countedTotal)}</span>
            </span>
          ) : (
            `Counted in cash possession up to this date (as loss to SCR) : ${formatRupees(countedTotal)}`
          )}
        </span>
      </div>
      {showHistory && (
  <MiscHistoryDialog
    title={title}
    kind={kind}
    history={history}
    onClose={() => setShowHistory(false)}
  />
)}
    </div>
  );
}
