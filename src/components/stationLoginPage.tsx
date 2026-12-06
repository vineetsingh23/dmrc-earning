import { useEffect, useState } from 'react';
import { ArrowRight, ChevronDown, HardDrive, LoaderCircle, MapPin, Moon, RefreshCw, Sun } from 'lucide-react';
import type { StationRecord } from '../lib/registerTypes';
import { useThemeMode } from '../hooks/useThemeMode';
import type { DeviceLoginOutcome } from '../lib/stationAuth';
import { getDeviceIdentity, formatDeviceId } from '../lib/deviceIdentity';

// present when a server is configured: the PC is checked against the approved list instead of picking any station
interface DeviceLogin { isChecking: boolean; outcome?: DeviceLoginOutcome; onCheckAgain: () => void }
interface EmployeeLogin {
  stationName: string;
  error?: string;
  onSignIn: (employeeId: string, password: string) => Promise<void>;
  onRegister: (employeeId: string, password: string) => Promise<void>;
}
const loginButtonClass = 'group inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-login-accent px-4 py-3 text-sm font-bold text-login-accent-text shadow-lg shadow-login-ring transition hover:-translate-y-0.5 hover:bg-login-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-login-accent disabled:cursor-not-allowed disabled:opacity-50';

interface StationLoginPageProps {
  stations: StationRecord[];
  onLogin: (stationName: string) => void;
  device?: DeviceLogin;
  employee?: EmployeeLogin;
  serverRequired?: boolean;
}

// what the person sees for each answer of the server
function deviceMessage(outcome: DeviceLoginOutcome | undefined): { title: string; text: string; showDeviceId: boolean } {
  switch (outcome?.status) {
    case 'approved': return { title: 'PC approved', text: `This PC is approved for ${outcome.stationName}. Sign in with your employee account.`, showDeviceId: false };
    case 'unregistered': return { title: 'New PC', text: 'This PC is not on the list yet. Choose the station it belongs to and request access; the administrator approves it.', showDeviceId: true };
    case 'pending': return { title: 'Waiting for approval', text: 'The request was sent. Give the device ID below to the administrator, then check again.', showDeviceId: true };
    case 'revoked': return { title: 'Access withdrawn', text: 'The administrator has withdrawn access for this PC.', showDeviceId: true };
    case 'wrong-station': return { title: 'Bound to another station', text: `This PC is approved for ${outcome.boundStationName || 'another station'}.`, showDeviceId: true };
    case 'offline': return { title: 'No connection', text: 'The server cannot be reached. This PC must connect to the internet once to sign in.', showDeviceId: false };
    case 'error': return { title: 'Sign-in failed', text: outcome.message, showDeviceId: false };
    default: return { title: 'Sign in with this PC', text: 'Only PCs approved by the administrator can open a station register.', showDeviceId: false };
  }
}

// decorative metro line with station stops, drawn in the two accent colors
function MetroLineDecoration() {
  return (
    <svg aria-hidden="true" viewBox="0 0 400 48" className="block h-auto w-full">
      <path d="M0 16 H150 Q170 16 180 26 L196 40 Q204 46 216 46 H400" fill="none" stroke="var(--login-line-2)" strokeWidth="5" strokeLinecap="round" opacity="0.85" />
      <path d="M0 30 H120 Q140 30 152 20 L166 8 Q174 2 186 2 H400" fill="none" stroke="var(--login-accent)" strokeWidth="5" strokeLinecap="round" />
      {[40, 250, 340].map(x => <circle key={`a${x}`} cx={x} cy={x < 150 ? 30 : 2} r="5" fill="var(--login-input)" stroke="var(--login-accent)" strokeWidth="3" />)}
      {[90, 290].map(x => <circle key={`b${x}`} cx={x} cy={x < 150 ? 16 : 46} r="5" fill="var(--login-input)" stroke="var(--login-line-2)" strokeWidth="3" />)}
    </svg>
  );
}

export default function StationLoginPage({ stations, onLogin, device, employee, serverRequired = false }: StationLoginPageProps) {
  const [deviceId, setDeviceId] = useState('');
  const [selectedStationName, setSelectedStationName] = useState(stations[0]?.name ?? '');
  const [employeeId, setEmployeeId] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { isDarkMode, toggleDarkMode } = useThemeMode();
  const themeLabel = `Switch to ${isDarkMode ? 'light' : 'dark'} mode`;
  const message = device ? deviceMessage(device.outcome) : undefined;
  const canRequestAccess = !device || device.outcome?.status === 'unregistered';

  useEffect(() => {
    if (!device) return;
    getDeviceIdentity().then(identity => setDeviceId(identity.deviceId), () => setDeviceId(''));
  }, [device]);

  async function submitEmployeeForm(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!employee) return;
    setFormError('');
    if (authMode === 'register' && password !== confirmPassword) {
      setFormError('Passwords do not match.');
      return;
    }
    setIsSubmitting(true);
    try {
      if (authMode === 'register') await employee.onRegister(employeeId, password);
      else await employee.onSignIn(employeeId, password);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="login-backdrop relative grid min-h-screen place-items-center overflow-hidden p-4 text-login-text sm:p-8">
      <div aria-hidden="true" className="login-glow-1 pointer-events-none absolute -left-40 -top-40 size-[28rem] rounded-full blur-3xl" />
      <div aria-hidden="true" className="login-glow-2 pointer-events-none absolute -bottom-48 -right-40 size-[34rem] rounded-full blur-3xl" />

      <button
        type="button"
        onClick={toggleDarkMode}
        aria-label={themeLabel}
        title={themeLabel}
        className="login-card absolute right-4 top-4 inline-flex items-center gap-2 rounded-full px-3.5 py-2 text-sm font-semibold text-login-text transition hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-login-accent sm:right-6 sm:top-6"
      >
        {isDarkMode
          ? <Sun className="size-4 text-amber-300" aria-hidden="true" />
          : <Moon className="size-4 text-login-line-2" aria-hidden="true" />}
        <span>{isDarkMode ? 'Light' : 'Dark'}</span>
      </button>

      <section className="login-card relative w-full max-w-md overflow-hidden rounded-3xl">
        <div className="px-6 pt-6 sm:px-8 sm:pt-8">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-white p-2 shadow-sm ring-1 ring-login-card-border">
                <img src="/Delhi_Metro.png" alt="Delhi Metro" className="max-h-full w-auto object-contain" />
              </span>
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-login-accent">DMRC</p>
                <p className="text-sm font-semibold">Earning Register</p>
              </div>
            </div>
            <span className="rounded-full bg-login-chip px-3 py-1 text-xs font-semibold text-login-muted">
              {stations.length} {stations.length === 1 ? 'station' : 'stations'}
            </span>
          </div>
        </div>

        <div className="mt-4 px-2"><MetroLineDecoration /></div>

        <div className="px-6 pb-6 pt-4 sm:px-8 sm:pb-8">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-login-muted">Station workspace</p>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight">{employee ? 'Employee sign in' : 'Welcome back'}</h1>
          {serverRequired ? (
            <div className="mt-3 rounded-xl border border-login-input-border bg-login-input p-4 text-sm leading-6 text-login-muted" role="alert">
              Employee sign-in needs the secure server. Configure <code>VITE_API_URL</code> in the app’s <code>.env.local</code> and restart it.
            </div>
          ) : employee ? (
            <p className="mt-2 text-sm leading-6 text-login-muted">
              This approved PC is assigned to <strong className="text-login-text">{employee.stationName}</strong>. Sign in or create an employee login to continue.
            </p>
          ) : device && message ? (
            <div className="mt-2 rounded-xl border border-login-input-border bg-login-input p-4" role="status" aria-live="polite">
              <p className="text-sm font-bold">{message.title}</p>
              <p className="mt-1 text-sm leading-6 text-login-muted">{message.text}</p>
              {message.showDeviceId && deviceId && (
                <p className="mt-3 break-all font-mono text-sm font-semibold tracking-wide" aria-label="Device ID">{formatDeviceId(deviceId)}</p>
              )}
            </div>
          ) : !serverRequired && (
            <p className="mt-2 text-sm leading-6 text-login-muted">Choose your station to open its daily earning register and cash summary.</p>
          )}

          {employee && !serverRequired && (
            <form className="mt-6 space-y-4" onSubmit={event => void submitEmployeeForm(event)}>
              <label className="block text-sm font-semibold">
                Station
                <input
                  type="text"
                  value={employee.stationName}
                  readOnly
                  className="login-select mt-2 min-h-12 w-full rounded-xl border border-login-input-border bg-login-input px-4 text-sm font-medium text-login-muted outline-none"
                />
              </label>
              <label className="block text-sm font-semibold">
                Employee ID
                <input
                  type="text"
                  autoComplete="username"
                  required
                  maxLength={50}
                  value={employeeId}
                  onChange={event => setEmployeeId(event.target.value)}
                  className="login-select mt-2 min-h-12 w-full rounded-xl border border-login-input-border bg-login-input px-4 text-sm font-medium text-login-text outline-none transition focus:border-login-accent focus:ring-4 focus:ring-login-ring"
                />
              </label>
              <label className="block text-sm font-semibold">
                Password
                <input
                  type="password"
                  autoComplete={authMode === 'register' ? 'new-password' : 'current-password'}
                  required
                  minLength={authMode === 'register' ? 8 : undefined}
                  maxLength={128}
                  value={password}
                  onChange={event => setPassword(event.target.value)}
                  className="login-select mt-2 min-h-12 w-full rounded-xl border border-login-input-border bg-login-input px-4 text-sm font-medium text-login-text outline-none transition focus:border-login-accent focus:ring-4 focus:ring-login-ring"
                />
              </label>
              {authMode === 'register' && (
                <label className="block text-sm font-semibold">
                  Confirm password
                  <input
                    type="password"
                    autoComplete="new-password"
                    required
                    minLength={8}
                    maxLength={128}
                    value={confirmPassword}
                    onChange={event => setConfirmPassword(event.target.value)}
                    className="login-select mt-2 min-h-12 w-full rounded-xl border border-login-input-border bg-login-input px-4 text-sm font-medium text-login-text outline-none transition focus:border-login-accent focus:ring-4 focus:ring-login-ring"
                  />
                </label>
              )}
              {(formError || employee.error) && (
                <p className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-login-text" role="alert">
                  {formError || employee.error}
                </p>
              )}
              <button type="submit" disabled={isSubmitting} className={loginButtonClass}>
                {isSubmitting ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <ArrowRight className="size-4" aria-hidden="true" />}
                {authMode === 'register' ? 'Create employee login' : 'Sign in'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode(authMode === 'login' ? 'register' : 'login');
                  setFormError('');
                  setConfirmPassword('');
                }}
                className="w-full py-2 text-sm font-semibold text-login-accent underline-offset-4 hover:underline"
              >
                {authMode === 'login' ? 'First time here? Create an employee login' : 'Already registered? Sign in'}
              </button>
            </form>
          )}

          {!employee && !serverRequired && canRequestAccess && (
            <>
              <label htmlFor="station-selection" className="mb-2 mt-7 block text-sm font-semibold">Station</label>
              <div className="relative mb-5">
                <MapPin className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-login-accent" aria-hidden="true" />
                <select
                  id="station-selection"
                  value={selectedStationName}
                  onChange={event => setSelectedStationName(event.target.value)}
                  className="login-select min-h-12 w-full appearance-none rounded-xl border border-login-input-border bg-login-input pl-10 pr-10 text-sm font-medium text-login-text outline-none transition focus:border-login-accent focus:ring-4 focus:ring-login-ring"
                >
                  {stations.map(station => <option key={station.name} value={station.name}>{station.name}</option>)}
                </select>
                <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-login-muted" aria-hidden="true" />
              </div>

              <button
                type="button"
                disabled={!selectedStationName || device?.isChecking}
                onClick={() => selectedStationName && onLogin(selectedStationName)}
                className={loginButtonClass}
              >
                {device ? 'Request access' : 'Open register'} <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
              </button>
            </>
          )}

          {!employee && device && !canRequestAccess && (
            <button type="button" disabled={device.isChecking} onClick={device.onCheckAgain} className={`${loginButtonClass} mt-5`}>
              {device.isChecking ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <RefreshCw className="size-4" aria-hidden="true" />}
              {device.outcome ? 'Check again' : 'Sign in'}
            </button>
          )}

          <p className="mt-6 flex items-center justify-center gap-2 text-center text-xs text-login-muted">
            <HardDrive className="size-3.5" aria-hidden="true" />
            {serverRequired ? 'Server-backed employee authentication is required to open the register.' : 'Your register data is stored on this PC and synced to the server.'}
          </p>
        </div>
      </section>
    </main>
  );
}
