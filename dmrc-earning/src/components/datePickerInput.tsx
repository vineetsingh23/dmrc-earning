import { useRef, type InputHTMLAttributes } from "react";
import { CalendarDays } from "lucide-react";

type PickerType = "date" | "datetime-local";

interface DatePickerInputProps
  extends Omit<
    InputHTMLAttributes<HTMLInputElement>,
    "type" | "value" | "onChange"
  > {
  type: PickerType;
  value: string;
  onChange: (value: string) => void;
  ariaLabel: string;
  displayValue?: string;
  displayValueClassName?: string;
  wrapperClassName?: string;
  iconButtonClassName?: string;
  iconClassName?: string;
}

export default function DatePickerInput({
  type,
  value,
  onChange,
  ariaLabel,
  displayValue,
  displayValueClassName = "min-w-0 flex-1 truncate text-xs text-card-text",
  wrapperClassName = "flex min-w-0 items-center gap-1",
  iconButtonClassName = "inline-flex shrink-0 items-center justify-center rounded-md p-1.5 text-primary transition hover:bg-input-focus",
  iconClassName = "size-4",
  className,
  ...inputProps
}: DatePickerInputProps) {
  const inputReference = useRef<HTMLInputElement>(null);

  const openPicker = () => {
    const input = inputReference.current;
    if (!input) return;

    if (input.showPicker) {
      input.showPicker();
    } else {
      input.focus();
    }
  };

  return (
    <div
      className={`${wrapperClassName} ${displayValue !== undefined ? "relative" : ""}`}
    >
      {displayValue !== undefined && (
        <span className={displayValueClassName}>{displayValue}</span>
      )}
      <input
        {...inputProps}
        ref={inputReference}
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-label={ariaLabel}
        className={
          displayValue === undefined
            ? className
            : "absolute inset-y-0 left-0 z-0 h-full w-[calc(100%-2rem)] cursor-pointer opacity-0"
        }
      />
      <button
        type="button"
        tabIndex={-1}
        onClick={openPicker}
        aria-label={`Open ${type === "date" ? "date" : "date and time"} picker`}
        className={`${iconButtonClassName} ${displayValue !== undefined ? "relative z-10" : ""}`}
      >
        <CalendarDays className={iconClassName} aria-hidden="true" />
      </button>
    </div>
  );
}
