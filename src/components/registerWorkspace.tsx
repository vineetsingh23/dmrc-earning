import { useMemo, useState } from "react";
import { Link, Navigate, Route, Routes } from "react-router-dom";
import { BookOpen } from "lucide-react";
import AppHeader from "./layout/appHeader";
import {
  bankRoundingAmount,
  tomOperators,
} from "../lib/businessRules";
import { effectiveDetailListRows } from "../lib/carriedLists";
import { addCarriedDetailListRow, deleteCarriedDetailListRow, updateCarriedDetailListCell } from "../handlers/carriedListsHandlers";
import { addMiscRow, deleteMiscRow, updateMiscEntryCell,commitMiscEntryRow } from "../handlers/miscEntryHandlers";
import { miscRowCountOf, miscRowsOf, type MiscKind } from "../lib/miscEntries";
import MiscEntryCard from "./dashboard/miscEntryCard";
import { updateDetailListCell } from "../handlers/detailListHandlers";
// import type { MiscKind } from '../lib/miscEntries';
import EarningSheetTable from "./stationEarning/earningSheetTable";
import CashInHandCard from "./dashboard/cashInHandCard";
import CashInPossessionCard from "./dashboard/cashInPossessionCard";
import SendToBankDialog from "./dashboard/sentToBankDialog";
import { shiftEntryColumns } from "../lib/shiftEntrycolumns";
import { finalEarningColumns } from "../lib/finalEarningColumns";

import { deleteEntryRow, updateEntryCell } from "../handlers/entryCellHandler";
import { updateCashCount } from "../handlers/cashcountHandlers";
import { recordBankTransfer } from "../handlers/cashToBankHandlers";
import { useRegisterData } from "../hooks/useRegisterData";
import { useDashboardFigures } from "../hooks/useDashboardFigures";
import { useBankNoteDraft } from "../hooks/useBankNoteDraft";
import { useThemeMode } from "../hooks/useThemeMode";
import ImprestIssueCard from "./dashboard/imprestIssueCard";
import AdvanceReceivedCard from "./dashboard/advanceReceivedCard";
import TvmEarningPage from "./stationEarning/tvmEarningPage";
import FinalEarningPage from "./stationEarning/finalEarningPage";
import DailyReportPage from "./dailyReportPage";
import {
  dashboardGridClass,
  primaryButtonClass,
  stackedCardsClass,
} from "../globalStyles";
import DetailListCard from "./dashboard/detailListCard";
import {type DetailListKind } from "../lib/registerTypes";
import StationStatisticsCard from "./stationOverview/stationStatistics";
import type { StationRecord } from "../lib/registerTypes";
import { filterByFacilities } from "../lib/earningColumns";
import EarningHistogramCard from "./stationOverview/earningHistogram";
import { useWeeklyBackup } from "../hooks/useWeeklyBackup";
import BackupFolderCard from "./dashboard/backupFolderCard";
import BackupToolbar from "./dashboard/backupToolbar";
import SettingsPage from "./settingsPage";
import {
  stepCashCountBack,
  stepCashCountForward,
} from "../lib/cashCountHistory";
import UserGuide from "./dashboard/userGuide";
// import { reconcileOperatorAdvance } from "../handlers/advanceReconciliationHandler";
// const weeklyBackup = useWeeklyBackup(station.name, registerState , isLoading);
import {
  getAdvanceMatchView,
  toggleAdvanceMatch,
  releaseAdvanceMatchBeforeShiftEdit,
  releaseAdvanceMatchBeforeAdvanceEdit,
} from "../handlers/advanceReconciliationHandler";

interface RegisterWorkspaceProps {
  station: StationRecord;
  onLogout: () => void;
}

export default function RegisterWorkspace({
  station,
  onLogout,
}: RegisterWorkspaceProps) {
  const visibleShiftColumns = useMemo(
    () =>
      filterByFacilities(shiftEntryColumns, {
        hasSv4Recharge: station.hasSv4Recharge,
        hasParking: station.hasParking,
      }),
    [station],
  );
  const visibleFinalColumns = useMemo(
    () =>
      filterByFacilities(finalEarningColumns, {
        hasSv4Recharge: station.hasSv4Recharge,
        hasParking: station.hasParking,
      }),
    [station],
  );

  // <EarningSheetTable columns={visibleShiftColumns} ... />
  // ...all of your old App code goes here...

  const {
    registerState,
    updateRegisterState,
    storageStatus,
    storageError,
    isLoaded,
  } = useRegisterData(station.name);
  const weeklyBackup = useWeeklyBackup(station.name, registerState, isLoaded);

  const [selectedDate, setSelectedDate] = useState(
    new Date().toISOString().slice(0, 10),
  );
  const [isSendDialogOpen, setIsSendDialogOpen] = useState(false);
  const { isDarkMode, toggleDarkMode } = useThemeMode();
  const rowsOfSelectedDate = registerState.shiftEntries[selectedDate] ?? {};

  const renderDetailList = (
    title: string,
    listKind: DetailListKind,
    columnTitles: string[],
  ) => (
    <DetailListCard
      title={title}
      listKind={listKind}
      columnTitles={columnTitles}
      listRows={registerState.detailLists?.[selectedDate]?.[listKind] ?? []}
      onCellChange={(rowIndex, columnIndex, newValue) =>
        updateRegisterState((draftState) =>
          updateDetailListCell(
            draftState,
            selectedDate,
            listKind,
            rowIndex,
            columnIndex,
            newValue,
          ),
        )
      }
      onAddRow={() =>
        updateRegisterState((draftState) => {
          draftState.detailLists ??= {};
          const dateLists = (draftState.detailLists[selectedDate] ??= {});
          const rows = (dateLists[listKind] ??= []);
          while (rows.length < 3) rows.push(columnTitles.map(() => ""));
          rows.push(columnTitles.map(() => ""));
        })
      }
      onDeleteRow={(rowIndex) =>
        updateRegisterState((draftState) => {
          const rows = draftState.detailLists?.[selectedDate]?.[listKind];
          if (rows && rowIndex < rows.length) rows.splice(rowIndex, 1);
        })
      }
    />
  );
 const renderMiscCard = (title: string, kind: MiscKind) => (
  <MiscEntryCard
    title={title}
    kind={kind}
    onRowCommit={(rowIndex, originalRow) =>
      updateRegisterState((draftState) =>
        commitMiscEntryRow(draftState, kind, rowIndex, originalRow),
      )
    }
    rows={miscRowsOf(registerState, kind)}
    rowCount={miscRowCountOf(registerState, kind)}
    selectedDate={selectedDate}
    history={registerState.miscHistory ?? []}
    countedTotal={
      kind === "miscDebit"
        ? figures.miscDebitTotal
        : figures.miscCreditTotal
    }
      onCellChange={(rowIndex, columnIndex, newValue) =>
        updateRegisterState((draftState) =>
          updateMiscEntryCell(
            draftState,
            selectedDate,
            kind,
            rowIndex,
            columnIndex,
            newValue,
          ),
        )
      }
      onAddRow={() =>
        updateRegisterState((draftState) => addMiscRow(draftState, kind))
      }
      onDeleteRow={(rowIndex) =>
        updateRegisterState((draftState) =>
          deleteMiscRow(draftState, kind, rowIndex),
        )
      }
    />
  );

  const figures = useDashboardFigures(registerState, selectedDate);
  const noteDraft = useBankNoteDraft(
    selectedDate,
    figures.cashCountsInHand,
    figures.amountDueToBank,
    figures.existingTransfer,
  );
  const canSendToBank =
    !figures.existingTransfer && figures.amountDueToBank >= bankRoundingAmount;

  const changeCashCount = (countKey: string, typedValue: string) =>
    updateRegisterState((draftState) =>
      updateCashCount(
        draftState,
        selectedDate,
        figures.cashCountsInHand,
        countKey,
        typedValue,
      ),
    );

  const confirmBankTransfer = (slipNumber: string) => {
    updateRegisterState((draftState) =>
      recordBankTransfer(draftState, {
        date: selectedDate,
        amountToBank: figures.amountDueToBank,
        slipNumber,
        noteCountsToSend: noteDraft.noteCountsToSend,
        cashCountsInHand: figures.cashCountsInHand,
      }),
    );
    setIsSendDialogOpen(false);
  };

  if (storageStatus === "loading") {
    return (
      <main className="p-6 text-slate-700 dark:text-slate-200">
        Loading locally saved register data…
      </main>
    );
  }

  if (!isLoaded) {
    return (
      <div className="app-shell bg-my-gradient min-h-screen text-tx transition-colors">
        <AppHeader
          stationName={station.name}
          selectedDate={selectedDate}
          onDateChange={setSelectedDate}
          isDarkMode={isDarkMode}
          onToggleDarkMode={toggleDarkMode}
          showNavigation={false}
        />
        <main className="mx-auto max-w-screen-2xl p-4 md:p-6">
          <SettingsPage
            storageStatus={storageStatus}
            storageError={storageError}
            onLogout={onLogout}
          />
          <p className="mx-auto mt-4 max-w-2xl text-sm text-mu">
            Register data could not be loaded. Check that this browser allows
            IndexedDB before continuing.
          </p>
          </main>
      </div>
    );
  }
  return (
    <div className="app-shell min-h-screen text-tx transition-colors">
      <AppHeader
        stationName={station.name}
        selectedDate={selectedDate}
        onDateChange={setSelectedDate}
        isDarkMode={isDarkMode}
        onToggleDarkMode={toggleDarkMode}
      />

      <main className="mx-auto min-h-[calc(100vh-68px)] max-w-screen-2xl p-4 md:p-6">
        <Routes>
          <Route
            path="/"
            element={
              <div className={dashboardGridClass}>
                <header className="page-intro col-span-full w-full flex justify-between">
                  <h1 className="page-info">Station cash dashboard</h1>
                  <Link
                    to="/user-guide"
                    className="inline-flex items-center gap-2 rounded-xl bg-card px-4 py-2 text-sm font-semibold text-card-text hover:ring-1 hover:ring-focus transition duration-150 ring-1"
                  >
                    <BookOpen className="size-4" aria-hidden="true" />
                    User guide
                  </Link>
                </header>
                <CashInHandCard
                  totalCashInHand={figures.totalCashInHand}
                  osTotalPaidAmount={figures.osTotalPaidAmount}
                  previousDaysCash={figures.previousDaysCash}
                  currentDayEarning={figures.currentDayEarning}
                  amountDueToBank={figures.amountDueToBank}
                  existingTransfer={figures.existingTransfer}
                  noteDraft={noteDraft}
                  canSendToBank={canSendToBank}
                  advanceReceivedTotal={figures.advanceReceivedTotal}
                  onSendToBankClick={() => setIsSendDialogOpen(true)}
                />
                <CashInPossessionCard
                  cashCountsInHand={figures.cashCountsInHand}
                  miscCreditTotal={figures.miscCreditTotal}
                  miscDebitTotal={figures.miscDebitTotal}
                  looseCoinAmount={figures.looseCoinsAmount}
                  cashCountsSource={figures.cashCountsSource}
                  countHistory={registerState.cashCountHistory?.[selectedDate]}
                  onBack={() =>
                    updateRegisterState((draftState) => {
                      stepCashCountBack(draftState, selectedDate);
                    })
                  }
                  onNext={() =>
                    updateRegisterState((draftState) => {
                      stepCashCountForward(draftState, selectedDate);
                    })
                  }
                  denominationTotalAmount={figures.denominationTotalAmount}
                  imprestAndAdvanceIssuedTotal={
                    figures.imprestAndAdvanceIssuedTotal
                  }
                  totalCashInHand={figures.totalCashInHand}
                  onCountChange={changeCashCount}
                />
                <div className={stackedCardsClass}>
                  <ImprestIssueCard
                    listRows={effectiveDetailListRows(
                      registerState,
                      selectedDate,
                      "imprestIssue",
                    )}
                    onAdvanceChange={(rowIndex, typedValue) =>
                      updateRegisterState((draftState) =>
                        updateCarriedDetailListCell(
                          draftState,
                          selectedDate,
                          "imprestIssue",
                          rowIndex,
                          2,
                          typedValue,
                        ),
                      )
                    }
                    onTomNumberChange={(rowIndex, typedValue) =>
                      updateRegisterState((draftState) =>
                        updateCarriedDetailListCell(
                          draftState,
                          selectedDate,
                          "imprestIssue",
                          rowIndex,
                          0,
                          typedValue,
                        ),
                      )
                    }
                    onAddRow={() =>
                      updateRegisterState((draftState) => {
                        const rows = effectiveDetailListRows(draftState, selectedDate, "imprestIssue");
                        addCarriedDetailListRow(
                          draftState,
                          selectedDate,
                          "imprestIssue",
                          tomOperators.map((tomOperator) => [
                            tomOperator.tomNumber,
                            String(tomOperator.imprestAmount),
                            "",
                          ]),
                          [`Additional ${Math.max(rows.length - tomOperators.length, 0) + 1}`, "0", ""],
                        );
                      })
                    }
                    onDeleteRow={(rowIndex) =>
                      updateRegisterState((draftState) =>
                        deleteCarriedDetailListRow(
                          draftState,
                          selectedDate,
                          "imprestIssue",
                          rowIndex,
                          tomOperators.length,
                        ),
                      )
                    }
                  />
                  <AdvanceReceivedCard
  listRows={effectiveDetailListRows(
    registerState,
    selectedDate,
    "advanceReceived",
  )}
  onAdvanceChange={(rowIndex, typedValue) =>
    updateRegisterState((draftState) => {
      const operatorNumber = tomOperators[rowIndex]?.tomNumber;

      if (operatorNumber) {
        releaseAdvanceMatchBeforeAdvanceEdit(
          draftState,
          selectedDate,
          operatorNumber,
        );
      }

      updateCarriedDetailListCell(
        draftState,
        selectedDate,
        "advanceReceived",
        rowIndex,
        1,
        typedValue,
      );
    })
  }
  onTomNumberChange={(rowIndex, typedValue) =>
    updateRegisterState((draftState) =>
      updateCarriedDetailListCell(
        draftState,
        selectedDate,
        "advanceReceived",
        rowIndex,
        0,
        typedValue,
      ),
    )
  }
  onAddRow={() =>
    updateRegisterState((draftState) => {
      const rows = effectiveDetailListRows(draftState, selectedDate, "advanceReceived");
      addCarriedDetailListRow(
        draftState,
        selectedDate,
        "advanceReceived",
        tomOperators.map((tomOperator) => [tomOperator.tomNumber, ""]),
        [`Additional ${Math.max(rows.length - tomOperators.length, 0) + 1}`, ""],
      );
    })
  }
  onDeleteRow={(rowIndex) =>
    updateRegisterState((draftState) =>
      deleteCarriedDetailListRow(
        draftState,
        selectedDate,
        "advanceReceived",
        rowIndex,
        tomOperators.length,
      ),
    )
  }
/>
                </div>
                <div className="col-span-full grid grid-cols-1 gap-4 xl:grid-cols-2">
                  {renderMiscCard("Misc debit", "miscDebit")}
                  {renderMiscCard("Misc credit", "miscCredit")}
                </div>

                
                <div className="mb-4 col-span-3">
                  {renderDetailList("Penalty details", "penaltyDetails", [
                    "ID",
                    "Date & time",
                    "Penalty section",
                    "Penalty Detail",
                    "Penalty type", // Manual Penalty | Cash by HHT | Penalty by Purse
                    "Passenger name",
                    "Passenger contact no.",
                    "Address of passenger",
                    "Penalty amount",
                  
                  ])}
                </div>    
                {/* <div className="mb-4 grid grid-cols-[repeat(auto-fit,minmax(300px,1fr))] gap-3">
                  {renderDetailList(
                    "Details of out-source earning",
                    "outsourceEarning",
                    ["Item", "Amount"],
                  )}
                  {renderDetailList("Details of misc earning", "miscEarning", [
                    "Reason",
                    "Amount",
                  ])}
                </div>             */}

              </div>
            }
          />
          <Route
            path="/shift-entry"
            element={
              <div className="space-y-4">
                <header className="page-intro flex items-center justify-between gap-4">
                  <h1 className="page-info">CC and TOM Earning</h1>
                  <button
                    type="button"
                    onClick={() =>
                      updateRegisterState((draftState) => {
                        draftState.shiftRowCount += 1;
                      })
                    }
                    className={primaryButtonClass}
                  >
                    + Add row
                  </button>
                </header>
               <EarningSheetTable
  columns={visibleShiftColumns}
  frozenColumnCount={2}
  pinnedRightColumnCount={2}
  gridName="shift"
  rowCount={registerState.shiftRowCount}
  minimumAdditionalRowCount={12}
  onDeleteRow={(rowIndex) =>
    updateRegisterState((draftState) => {
      deleteEntryRow(
        draftState.shiftEntries,
        selectedDate,
        rowIndex,
        12,
      );
      draftState.shiftRowCount = Math.max(12, draftState.shiftRowCount - 1);
    })
  }
  readRow={(rowIndex) => {
    const row = rowsOfSelectedDate[rowIndex] ?? {};

    const matchView = getAdvanceMatchView(
      registerState,
      selectedDate,
      row,
    );

    return {
      ...row,
      advanceMatchEligible: String(matchView.eligible),
      advanceMatchDisplay: matchView.display,
    };
  }}
  readEntryValue={(rowIndex, fieldKey) =>
    rowsOfSelectedDate[rowIndex]?.[fieldKey] ?? ""
  }
  writeEntryValue={(rowIndex, fieldKey, newValue) =>
    updateRegisterState((draftState) => {
      // Handle manual checkbox confirmation.
      if (fieldKey === "advanceMatchConfirmed") {
        toggleAdvanceMatch(
          draftState,
          selectedDate,
          rowIndex,
          newValue === "true",
        );

        return;
      }

      // Restore the advance if a confirmed row is edited.
      releaseAdvanceMatchBeforeShiftEdit(
        draftState,
        selectedDate,
        rowIndex,
      );

      // Update the Shift Entry field.
      updateEntryCell(
        draftState.shiftEntries,
        selectedDate,
        rowIndex,
        fieldKey,
        newValue,
      );
    })
  }
/>
              </div>
            }
          />
          <Route
            path="/tvm-earning"
            element={
              <div className="space-y-4">
                <header className="page-intro flex items-center justify-between gap-4">
                  <h1 className="page-info">TVM Earning</h1>
                  <button
                    type="button"
                    onClick={() =>
                      updateRegisterState((draftState) => {
                        draftState.tvmRowCount += 1;
                      })
                    }
                    className={primaryButtonClass}
                  >
                    + Add row
                  </button>
                </header>
                <TvmEarningPage
                
                  registerState={registerState}
                  updateRegisterState={updateRegisterState}
                  date={selectedDate}
                />
              </div>
            }
          />
          <Route
            path="/final-earning"
            element={
              <div className="space-y-3">
                <h1 className="page-info">Final Earning</h1>

              <FinalEarningPage
                columns={visibleFinalColumns}
                registerState={registerState}
                date={selectedDate}
                />
                </div>
            }
          />
          <Route
            path="/daily-report"
            element={
              <div className="space-y-4">
                <header className="page-intro">
                  <h1 className="page-info">Morning Report</h1>
                </header>
                <DailyReportPage
                  registerState={registerState}
                  updateRegisterState={updateRegisterState}
                  date={selectedDate}
                  stationName={station.name}
                />
              </div>
            }
          />
          <Route
            path="/settings"
            element={
              <div className="space-y-3">
                <h1 className="page-info">
                  Settings and Website information
                </h1>
                <SettingsPage
                  storageStatus={storageStatus}
                  storageError={storageError}
                  onLogout={onLogout}
                  backupFolderCard={
                    <BackupFolderCard
                      {...weeklyBackup}
                      onChooseFolder={weeklyBackup.chooseFolder}
                      onBackUpNow={weeklyBackup.backUpNow}
                    />
                  }
                  backupToolbarCard={
                    <BackupToolbar
                      stationName={station.name}
                      date={selectedDate}
                      registerState={registerState}
                      updateRegisterState={updateRegisterState}
                      facilities={{
                        hasSv4Recharge: station.hasSv4Recharge,
                        hasParking: station.hasParking,
                      }}
                    />
                  }
                />
              </div>
            }
          />
          <Route path="/user-guide" element={<UserGuide />} />

          <Route path="*" element={<Navigate to="/" replace />} />
          <Route
            path="/station-overview"
            element={
              <div className="flex flex-col gap-4">
                <h1 className="page-info">Station Earning Statistics</h1>
                <StationStatisticsCard
                  registerState={registerState}
                  date={selectedDate}
                />
                <EarningHistogramCard
                  registerState={registerState}
                  date={selectedDate}
                />
              </div>
            }
          />
        </Routes>
        {isSendDialogOpen && (
          <SendToBankDialog
            amountDueToBank={figures.amountDueToBank}
            totalCashInHand={figures.totalCashInHand}
            noteTotalToSend={noteDraft.noteTotalToSend}
            onClose={() => setIsSendDialogOpen(false)}
            onConfirm={confirmBankTransfer}
          />
        )}
      </main>
    </div>
  );
}
