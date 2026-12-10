import { NavLink } from "react-router-dom";
import { Moon, Settings, Sun } from "lucide-react";
import { navigationPages } from "./navigationPages";
import {
  appHeaderClass,
  appHeaderContentClass,
  appHeaderControlsClass,
  datePickerClass,
  linkActiveClass,
  primaryButtonClass,
  themeButtonClass,
} from "../../globalStyles";
import DatePickerInput from "../datePickerInput";
import { motion } from "motion/react";
import { useState } from "react";

interface AppHeaderProps {
  stationName: string;
  selectedDate: string;
  onDateChange: (date: string) => void;
  isDarkMode: boolean;
  onToggleDarkMode: () => void;
  showNavigation?: boolean;
}

export default function AppHeader({
  stationName,
  selectedDate,
  onDateChange,
  isDarkMode,
  onToggleDarkMode,
  showNavigation = true,
}: AppHeaderProps) {
  const [hovered, setHovered] = useState<number | null>(null);
  return (
    <header className={appHeaderClass}>
      <div className={appHeaderContentClass}>
        <div className="flex min-w-70 items-center gap-4">
          <img src="/Delhi_Metro.png" className="size-14 w-35 border border-red-600 px-2 py-1 bg-white my-0 h-full rounded-2xl" />
          <div className="min-w-0">
            <p className="truncate text-lg font-bold text-big-number tracking-wide">
              Earning Register
            </p>
            <p className="truncate text-sm text-card-text">{stationName}</p>
          </div>
        </div>

        {showNavigation && (
          <nav
            aria-label="Main navigation"
            className="flex w-full items-center gap-2"
          >
            {navigationPages.map(({ label, path }, idx) => (
              <NavLink
                key={path}
                onMouseEnter={() => setHovered(idx)}
                onMouseLeave={() => setHovered(null)}
                to={path}
                end={path === "/"}
                className={({ isActive }) =>
                  `relative w-full rounded-full px-3 py-2 text-center text-xs text-nowrap transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300 ${
                    isActive
                      ? "font-semibold text-white"
                      : "text-neutral-200 hover:text-white"
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <motion.span className="relative z-10">{label}</motion.span>
                    {(hovered === idx || (hovered === null && isActive)) && (
                      <motion.div
                        layoutId="nav-hover"
                        initial={false}
                        transition={{
                          type: "spring",
                          stiffness: 500,
                          damping: 35,
                        }}
                        className="absolute inset-0 rounded-full bg-blue-600 shadow-md shadow-button-shadow"
                      />
                    )}
                  </>
                )}
              </NavLink>
            ))}
          </nav>
        )}

        <div className={appHeaderControlsClass}>
          <DatePickerInput
            type="date"
            ariaLabel="Select date"
            value={selectedDate}
            onChange={onDateChange}
            wrapperClassName={datePickerClass}
            iconButtonClassName="inline-flex items-center justify-center text-button-text"
            iconClassName="size-6"
            className="date-input"
          />
          {showNavigation && (
            <NavLink
              to="/settings"
              className={({ isActive }) =>
                `${primaryButtonClass} self-center justify-center ${
                  isActive ? linkActiveClass : ""
                }`
              }
            >
              <Settings />
            </NavLink>
          )}
          <button
            type="button"
            onClick={onToggleDarkMode}
            aria-label={`Switch to ${isDarkMode ? "light" : "dark"} mode`}
            title={`Switch to ${isDarkMode ? "light" : "dark"} mode`}
            className={`${themeButtonClass} inline-flex items-center justify-center self-center`}
          >
            {isDarkMode ? (
              <Sun className="size-5 text-yellow-300 " aria-hidden="true" />
            ) : (
              <Moon
                className="size-5 fill-blue-100 text-blue-100"
                aria-hidden="true"
              />
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
