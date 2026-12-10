import type { BankTransfer } from "../../lib/registerTypes";
import { formatRupees } from "../../lib/earningCalculations";
import CashToBankCard from "./cashToBankCard";
import { useBankNoteDraft } from "../../hooks/useBankNoteDraft";

import {

  cardHeaderClass,
  cardHeadingClass,

} from "../../globalStyles";
import {
  cashInHandOfDate,
  cashFromPreviousDays,
} from "../../lib/earningCalculations";
import { CircleCheck, Landmark } from "lucide-react";

interface CashInHandCardProps {
  totalCashInHand: ReturnType<typeof cashInHandOfDate>;
  previousDaysCash: ReturnType<typeof cashFromPreviousDays>;
  osTotalPaidAmount: number;
  currentDayEarning: number;
  advanceReceivedTotal: number;
  amountDueToBank: number;
  existingTransfer: BankTransfer | undefined;
  canSendToBank: boolean;
  onSendToBankClick: () => void;
  noteDraft: ReturnType<typeof useBankNoteDraft>;
}

export default function CashInHandCard({
  totalCashInHand,
  previousDaysCash,
  currentDayEarning,
  advanceReceivedTotal,
  amountDueToBank,
  existingTransfer,
  canSendToBank,
  onSendToBankClick,
  noteDraft,
  osTotalPaidAmount,
}: CashInHandCardProps) {
  const cardClass = "w-full min-w-0 overflow-auto duration-300 backdrop-blur-md rounded-2xl px-4 py-3 dark:bg-linear-to-tr dark:from-blue-900 dark:via-green-950 dark:to-blue-950 shadow-card-shadow  shadow-md hover:shadow-lg transition-[border-color,box-shadow]";
  const summaryRowClass = "flex justify-between border-b border-dashed border-b-table-border font-semibold py-1 px-2 tracking-wider text-blue-200/85 font-roboto";
  return (
    <div className={cardClass}>
      <div className={`${cardHeaderClass} flex-col items-start `}>
        <h1 className={cardHeadingClass}>Total cash in hand</h1>

        <small className="block text-muted capitalize">
          (unsent previous days + current day + TOM Advance)
        </small>
      </div>
      <div className="text-[26px] font-bold tracking-wide text-sky-500">
        {formatRupees(totalCashInHand)}
      </div>
      <div className="px-1 py-2">
        <div className={summaryRowClass}>
          <span>Previous days cash not yet sent</span>
          <b>{formatRupees(previousDaysCash)}</b>
        </div>
        <div className={summaryRowClass}>
          <span>Current day earning</span>
          <b>{formatRupees(currentDayEarning)}</b>
        </div>
        <div className={summaryRowClass}>
          <span>Advance received from TOMs</span>
          <b>{formatRupees(advanceReceivedTotal)}</b>
        </div>
        <div className={summaryRowClass}>
          <span>AFC+Misc Paid Amount</span>
          <b>{formatRupees(osTotalPaidAmount)}</b>
        </div>
      </div>
      <hr className="my-2 border-card-border" />
      <div className="py-2">
        <div className={summaryRowClass}>
          <span>
            Sent to bank
            {existingTransfer ? (
              <>
                {`. Slip No.  ${existingTransfer.slipNumber} `}
                <CircleCheck
                  size={23}
                  className="inline-block ml-2 text-success-text fill-success align-top"
                />
              </>
            ) : (
              ""
            )}
          </span>
          <b>{formatRupees(existingTransfer ? existingTransfer.amount : 0)}</b>
        </div>
        <div className={summaryRowClass}>
          <span>Due to bank (rounded down to ₹100)</span>
          <b>{formatRupees(amountDueToBank)}</b>
        </div>
      </div>

      <div className="font-semibold text-xs tracking-wide flex gap-2 my-4">
        <button
          
          disabled={!canSendToBank}
          onClick={onSendToBankClick}
          className={` py-2 rounded-2xl! px-4 items-center flex disabled:opacity-50 disabled:pointer-events-none dark:bg-linear-to-r dark:from-red-700 dark:to-red-900`}
        >
          <span>
            <Landmark className="size-5 mr-4 text-green-100 items-center" />
          </span>
          <span>Send {formatRupees(amountDueToBank)} to bank</span>
        </button>
      </div>
      <CashToBankCard
        existingTransfer={existingTransfer}
        noteDraft={noteDraft}
        amountDueToBank={amountDueToBank}
      />
    </div>
  );
}
