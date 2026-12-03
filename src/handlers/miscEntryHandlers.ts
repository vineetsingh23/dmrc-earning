
import {
  createEmptyRegisterState,
  type MiscKind,
  type RegisterState,
  type MiscHistoryEntry,
} from '../lib/registerTypes';

import {
  dayMonthYear,
  miscColumnIndex,
  miscRowCountOf,
} from '../lib/miscEntries';

// const columnNames = [
//   'Date',
//   'Equipment or Person Name',
//   'Amount',
//   'Remarks',
// ];

function addMiscHistory(
  state: RegisterState,
  entry: Omit<MiscHistoryEntry, 'id' | 'timestamp'>
) {
  state.miscHistory ??= [];

  state.miscHistory.push({
    ...entry,
    id: crypto.randomUUID(),
    timestamp: new Date().toISOString(),
  });
}

// Update one cell and record its history.
export function updateMiscEntryCell(
  state: RegisterState,
  selectedDate: string,
  kind: MiscKind,
  rowIndex: number,
  columnIndex: number,
  newValue: string
) {
  state.miscEntries ??= createEmptyRegisterState().miscEntries;

  const row = ((state.miscEntries![kind] ??= [])[rowIndex] ??= []);

  row[columnIndex] = columnIndex === miscColumnIndex.date && newValue
      ? dayMonthYear(newValue)
      : newValue;
  const nameIsEmpty = !(row[miscColumnIndex.name] ?? '').trim();
  const amountIsEmpty = !(row[miscColumnIndex.amount] ?? '').trim();
  const remarkIsEmpty = !(row[miscColumnIndex.remark] ?? '').trim();

  // Remove the date only when the entire row is empty.
  if (nameIsEmpty && amountIsEmpty && remarkIsEmpty) {
    row[miscColumnIndex.date] = '';
    return;
  }

  const dateIsEmpty = !(row[miscColumnIndex.date] ?? '').trim();

  if (columnIndex !== miscColumnIndex.date && newValue.trim() && dateIsEmpty) {
    row[miscColumnIndex.date] = dayMonthYear(selectedDate);
  }
}
  


export function commitMiscEntryRow(
  state: RegisterState,
  kind: MiscKind,
  rowIndex: number,
  originalRow: string[]
) {
  state.miscHistory ??= [];

  const currentRow = [
    ...(state.miscEntries?.[kind]?.[rowIndex] ?? []),
  ];

  const oldRow = [...originalRow];

  const isBlank = (row: string[]) =>
    row.every(value => !(value ?? '').trim());

  // No actual change.
  if (JSON.stringify(oldRow) === JSON.stringify(currentRow)) return;

  // Ignore a row that is still empty.
  if (isBlank(oldRow) && isBlank(currentRow)) return;

  const action = isBlank(oldRow) ? 'added' : 'edited';

  state.miscHistory.push({
    id: crypto.randomUUID(),
    kind,
    action,
    rowIndex,
    columnName: 'Complete row',
    oldValue: oldRow.join(' | '),
    newValue: currentRow.join(' | '),
    rowSnapshot: currentRow,
    timestamp: new Date().toISOString(),
  });
}
// Add an empty row.
export function addMiscRow(
  state: RegisterState,
  kind: MiscKind
) {
  const currentRowCount = miscRowCountOf(state, kind);

  state.miscRowCounts = {
    ...createEmptyRegisterState().miscRowCounts!,
    ...(state.miscRowCounts ?? {}),
    [kind]: currentRowCount + 1,
  };
}

// Delete an additional row and preserve its previous data.
export function deleteMiscRow(
  state: RegisterState,
  kind: MiscKind,
  rowIndex: number
) {
  const minimumRowCount =
    createEmptyRegisterState().miscRowCounts![kind];

  if (rowIndex < minimumRowCount) return;

  state.miscEntries ??= createEmptyRegisterState().miscEntries;

  const row = state.miscEntries![kind]?.[rowIndex];

  if (row?.some(value => (value ?? '').trim())) {
    addMiscHistory(state, {
      kind,
      action: 'deleted',
      rowIndex,
      columnName: 'Complete row',
      oldValue: row.join(' | '),
      newValue: '',
      rowSnapshot: [...row],
    });
  }

  state.miscEntries![kind]?.splice(rowIndex, 1);

  const currentRowCount = miscRowCountOf(state, kind);

  state.miscRowCounts = {
    ...createEmptyRegisterState().miscRowCounts!,
    ...(state.miscRowCounts ?? {}),
    [kind]: Math.max(
      minimumRowCount,
      currentRowCount - 1
    ),
  };
}
