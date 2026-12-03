
import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, History, Filter, NotebookDot } from 'lucide-react';
import DatePickerInput from '../datePickerInput';

import type {
  MiscKind,
  MiscHistoryEntry,
} from '../../lib/registerTypes';

interface MiscHistoryDialogProps {
  title: string;
  kind: MiscKind;
  history: MiscHistoryEntry[];
  onClose: () => void;
}

const formatDateTime = (timestamp: string) => {
  const date = new Date(timestamp);

  if (Number.isNaN(date.getTime())) return timestamp;

  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
};

const formatDateForInput = (timestamp: string) => {
  const date = new Date(timestamp);

  if (Number.isNaN(date.getTime())) return '';

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
};

const getActionLabel = (action: MiscHistoryEntry['action']) => {
  switch (action) {
    case 'added':
      return 'Created';
    case 'edited':
      return 'Updated';
    case 'deleted':
      return 'Deleted';
    default:
      return action;
  }
};

const getActionClass = (action: MiscHistoryEntry['action']) => {
  switch (action) {
    case 'added':
      return 'border border-emerald-500/25 bg-emerald-100 text-emerald-700 shadow-sm shadow-emerald-500/10 dark:bg-emerald-950/50 dark:text-emerald-300';
    case 'edited':
      return 'border border-blue-500/25 bg-blue-100 text-blue-700 shadow-sm shadow-blue-500/10 dark:bg-blue-950/50 dark:text-blue-300';
    case 'deleted':
      return 'border border-red-500/25 bg-red-100 text-red-700 shadow-sm shadow-red-500/10 dark:bg-red-950/50 dark:text-red-300';
    default:
      return 'border border-border bg-input-background text-card-text';
  }
};

export default function MiscHistoryDialog({
  title,
  kind,
  history,
  onClose,
}: MiscHistoryDialogProps) {
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [actionFilter, setActionFilter] = useState('all');

  const filteredHistory = useMemo(() => {
    return history
      .filter(entry => entry.kind === kind)
      .filter(entry => {
        const entryDate = formatDateForInput(entry.timestamp);

        if (fromDate && entryDate < fromDate) return false;
        if (toDate && entryDate > toDate) return false;

        if (
          actionFilter !== 'all' &&
          entry.action !== actionFilter
        ) {
          return false;
        }

        return true;
      })
      .sort(
        (a, b) =>
          new Date(b.timestamp).getTime() -
          new Date(a.timestamp).getTime()
      );
  }, [history, kind, fromDate, toDate, actionFilter]);

  const handleBackdropClick = (
    event: React.MouseEvent<HTMLDivElement>
  ) => {
    if (event.target === event.currentTarget) {
      onClose();
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[99999] flex items-center justify-center bg-slate-950/65 p-2 backdrop-blur-sm sm:p-4"
      onMouseDown={handleBackdropClick}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="misc-history-title"
        className="flex max-h-[92vh] w-full max-w-7xl flex-col overflow-hidden rounded-2xl border border-card-border bg-card shadow-2xl shadow-slate-950/25"
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-card-border bg-card-header px-4 py-3.5 shadow-md shadow-card-shadow sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <div className="rounded-xl border border-blue-500/20 bg-blue-500/10 p-2.5 text-blue-600 shadow-sm shadow-blue-500/10 dark:text-blue-300">
              <History size={22} />
            </div>

            <div className="min-w-0">
              <h2
                id="misc-history-title"
                className="truncate text-base font-bold uppercase tracking-[0.08em] text-header-text sm:text-lg"
              >
                {title} History
              </h2>

              <p className="mt-0.5 text-xs text-card-text/70">
                Read-only record of changes
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close history"
            className="shrink-0 rounded-xl border border-transparent p-2 text-card-text/70 transition-all hover:border-button-border hover:bg-button/10 hover:text-danger"
          >
            <X size={21} />
          </button>
        </div>

        {/* Filters */}
        <div className="flex shrink-0 flex-wrap items-end gap-3 border-b border-card-border bg-card px-4 py-3 sm:px-6">
          <div className="flex h-10 items-center gap-2 rounded-xl border border-border bg-input-background px-3 text-sm font-semibold text-card-text shadow-sm">
            <Filter size={16} className="text-primary" />
            Filters
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="misc-history-from"
              className="text-xs font-semibold text-card-text/70"
            >
              From date
            </label>

            <DatePickerInput
              id="misc-history-from"
              type="date"
              value={fromDate}
              max={toDate || undefined}
              onChange={setFromDate}
              ariaLabel="From date"
              wrapperClassName="flex h-10 min-w-0 items-center overflow-hidden rounded-lg border border-border bg-input-background shadow-sm transition focus-within:border-focus focus-within:ring-2 focus-within:ring-focus/30"
              className="h-full min-w-0 flex-1 bg-transparent px-3 text-sm text-card-text outline-none"
              iconButtonClassName="inline-flex h-full shrink-0 items-center justify-center px-3 text-primary transition hover:bg-input-focus"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="misc-history-to"
              className="text-xs font-semibold text-card-text/70"
            >
              To date
            </label>

            <DatePickerInput
              id="misc-history-to"
              type="date"
              value={toDate}
              min={fromDate || undefined}
              onChange={setToDate}
              ariaLabel="To date"
              wrapperClassName="flex h-10 min-w-0 items-center overflow-hidden rounded-lg border border-border bg-input-background shadow-sm transition focus-within:border-focus focus-within:ring-2 focus-within:ring-focus/30"
              className="h-full min-w-0 flex-1 bg-transparent px-3 text-sm text-card-text outline-none"
              iconButtonClassName="inline-flex h-full shrink-0 items-center justify-center px-3 text-primary transition hover:bg-input-focus"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="misc-history-action"
              className="text-xs font-semibold text-card-text/70"
            >
              Action
            </label>

            <select
              id="misc-history-action"
              value={actionFilter}
              onChange={event => setActionFilter(event.target.value)}
              className="h-10 min-w-36 rounded-lg border border-border bg-input-background px-3 text-sm text-card-text shadow-sm outline-none transition focus:border-focus focus:ring-2 focus:ring-focus/30"
            >
              <option value="all">All actions</option>
              <option value="added">Created</option>
              <option value="edited">Updated</option>
              <option value="deleted">Deleted</option>
            </select>
          </div>

          <button
            type="button"
            onClick={() => {
              setFromDate('');
              setToDate('');
              setActionFilter('all');
            }}
            className="h-10 rounded-lg border border-button-border bg-button px-3 text-sm font-semibold text-button-text shadow-md shadow-button-shadow transition-all hover:scale-[1.02] hover:bg-button-hover"
          >
            Clear filters
          </button>

          <div className="ml-auto flex h-10 items-center gap-2 rounded-xl border border-border bg-card-header px-3 text-sm text-card-text shadow-sm">
            <NotebookDot size={16} className="text-primary" />
            <span className="font-semibold">
              {filteredHistory.length} <span className="font-normal">record</span>
              {filteredHistory.length !== 1 ? 's' : ''}
            </span>
          </div>
        </div>

        {/* History table */}
        <div className="min-h-0 flex-1 overflow-auto bg-card p-3 sm:p-4">
          <div className="h-full overflow-hidden rounded-xl border border-table-border shadow-md shadow-table-shadow">
          <table className="w-full min-w-[950px] border-collapse text-left text-sm">
            <thead className="sticky top-0 z-10 border-b border-table-border bg-table-header text-xs uppercase tracking-[0.08em] text-table-text">
              <tr>
                <th className="whitespace-nowrap border-r border-table-border px-4 py-3.5">
                  Date &amp; Time
                </th>

                <th className="whitespace-nowrap border-r border-table-border px-4 py-3.5">
                  Action
                </th>

                <th className="whitespace-nowrap border-r border-table-border px-4 py-3.5 text-center">
                  Row
                </th>

               <th className="min-w-[220px] border-r border-table-border px-4 py-3.5">
                  Previous value
                </th>

                <th className="min-w-[220px] px-4 py-3.5">
                  New value
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-table-border">
              {filteredHistory.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="bg-table-body px-4 py-16 text-center text-card-text/70"
                  >
                    <History
                      size={32}
                      className="mx-auto mb-3 text-primary/50"
                    />

                    <p className="font-medium">
                      No history records found
                    </p>

                    <p className="mt-1 text-xs">
                      Try changing the date range or action filter.
                    </p>
                  </td>
                </tr>
              ) : (
                filteredHistory.map(entry => (
                  <tr
                    key={entry.id}
                    className="bg-table-body text-table-row-text transition-colors even:bg-table-row-alt hover:bg-table-row-hover"
                  >
                    <td className="whitespace-nowrap border-r border-table-border px-4 py-3 text-xs">
                      {formatDateTime(entry.timestamp)}
                    </td>

                    <td className="border-r border-table-border px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${getActionClass(entry.action)}`}
                      >
                        {getActionLabel(entry.action)}
                      </span>
                    </td>

                    <td className="whitespace-nowrap border-r border-table-border px-4 py-3 text-center font-bold">
                      {entry.rowIndex + 1}
                    </td>

                    <td className="max-w-[300px] whitespace-pre-wrap break-words border-r border-table-border px-4 py-3 text-card-text/70">
                      {entry.oldValue || '—'}
                    </td>

                    <td className="max-w-[300px] whitespace-pre-wrap break-words px-4 py-3 font-semibold text-card-text">
                      {entry.newValue || '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
          </div>
        </div>

        {/* Footer */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-t border-card-border bg-card-header px-4 py-3 shadow-[0_-4px_12px_-8px_var(--color-card-shadow)] sm:px-6">
          <p className="text-xs text-card-text/70">
            History records cannot be edited from this window.
          </p>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-button-border bg-button px-5 py-2 text-sm font-semibold text-button-text shadow-md shadow-button-shadow transition-all hover:scale-[1.02] hover:bg-button-hover"
          >
            Close
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
