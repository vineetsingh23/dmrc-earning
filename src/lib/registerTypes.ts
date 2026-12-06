export type RegisterRow = Record<string,string>;
// export type DetailListKind = 'imprestIssue' | 'advanceReceived';

export interface BankTransfer{
    amount:number;
    slipNumber:string;
    noteCounts:Record<string,number>;
    sentAt:string | null;
}

export type DetailListKind =
  | 'imprestIssue'
  | 'advanceReceived'
  | 'outsourceEarning'
  | 'miscEarning'
  | 'penaltyDetails';

export type MiscKind = 'miscDebit' | 'miscCredit';

export interface CashCountChange {
  countKey: string;
  from: number;
  to: number;
  at: number;
}

export interface CashCountHistory {
  changes: CashCountChange[];
  position: number;
}

export interface RegisterState {
  shiftRowCount: number;
  tvmRowCount: number;
  rowCountsInitialized?: boolean;
  shiftEntries: Record<string, Record<number, RegisterRow>>;
  tvmEntries: Record<string, Record<number, RegisterRow>>;
  detailLists: Record<string, Partial<Record<DetailListKind, string[][]>>>;
  cashCounts: Record<string, Record<string, number>>;
  bankTransfers: Record<string, BankTransfer>;
  imprestIssued: Record<string, Record<number, RegisterRow>>;
  advanceReceived: Record<string, Record<number, RegisterRow>>;
  reportFields?: Record<string, Record<string, string>>;
  miscEntries?: Record<MiscKind, string[][]>;
  miscRowCounts?: Record<MiscKind, number>;
  miscHistory?: MiscHistoryEntry[];
  cashCountHistory?: Record<string, CashCountHistory>;
}

export interface StationRecord {
  id: string;
  name: string;
  hasSv4Recharge: boolean;
  hasParking: boolean;
}

export interface MiscHistoryEntry {
  id: string;
  kind: MiscKind;
  action: 'added' | 'edited' | 'deleted';
  rowIndex: number;
  columnName: string;
  oldValue: string;
  newValue: string;
  rowSnapshot: string[];
  timestamp: string;
}

export const createEmptyRegisterState = (): RegisterState => ({
  shiftRowCount: 12,
  tvmRowCount: 12,
  rowCountsInitialized: true,
  shiftEntries: {},
  tvmEntries: {},
  detailLists: {},
  cashCounts: {},
  bankTransfers: {},
  imprestIssued: {},
  advanceReceived: {},
  cashCountHistory: {},
  reportFields: {},
  miscEntries: { miscDebit: [], miscCredit: [] },
  miscRowCounts: { miscDebit: 6, miscCredit: 6 },
  miscHistory: [],
});
