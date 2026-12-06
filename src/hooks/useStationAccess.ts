import { useCallback, useEffect, useState } from 'react';
import { isServerEnabled } from '../lib/apiConfig';
import {
  checkDeviceWithServer,
  clearStationSession,
  loginEmployeeWithServer,
  registerEmployeeWithServer,
  type DeviceLoginOutcome,
  type EmployeeAuthResult,
} from '../lib/stationAuth';

export type StationAccess =
  | { phase: 'checking' }
  | { phase: 'open'; stationName: string; employeeId: string }
  | { phase: 'login'; outcome?: DeviceLoginOutcome; stationName?: string; employeeError?: string }
  | { phase: 'server-required' };

function accessAfterEmployeeAuth(result: EmployeeAuthResult, previous: Extract<StationAccess, { phase: 'login' }>): StationAccess {
  return result.status === 'authenticated'
    ? { phase: 'open', stationName: result.session.stationName, employeeId: result.session.employeeId }
    : { ...previous, employeeError: result.message };
}

export function useStationAccess() {
  const [access, setAccess] = useState<StationAccess>(() => isServerEnabled ? { phase: 'checking' } : { phase: 'server-required' });

  const checkDevice = useCallback(async () => {
    setAccess({ phase: 'checking' });
    await clearStationSession();
    const outcome = await checkDeviceWithServer();
    setAccess(outcome.status === 'approved'
      ? { phase: 'login', stationName: outcome.stationName }
      : { phase: 'login', outcome });
  }, []);

  useEffect(() => {
    if (isServerEnabled) void checkDevice();
  }, [checkDevice]);

  const requestAccess = useCallback(async (stationName: string) => {
    setAccess({ phase: 'checking' });
    const outcome = await checkDeviceWithServer(stationName);
    setAccess(outcome.status === 'approved'
      ? { phase: 'login', stationName: outcome.stationName }
      : { phase: 'login', outcome });
  }, []);

  const signInEmployee = useCallback(async (employeeId: string, password: string) => {
    if (access.phase !== 'login' || !access.stationName) return;
    const previous = access;
    const result = await loginEmployeeWithServer(access.stationName, employeeId, password);
    setAccess(accessAfterEmployeeAuth(result, previous));
  }, [access]);

  const registerEmployee = useCallback(async (employeeId: string, password: string) => {
    if (access.phase !== 'login' || !access.stationName) return;
    const previous = access;
    const result = await registerEmployeeWithServer(access.stationName, employeeId, password);
    setAccess(accessAfterEmployeeAuth(result, previous));
  }, [access]);

  const signOut = useCallback(async () => {
    await clearStationSession();
    await checkDevice();
  }, [checkDevice]);

  const handleAccessLost = useCallback(() => { void checkDevice(); }, [checkDevice]);

  return { access, requestAccess, checkDevice, signInEmployee, registerEmployee, signOut, handleAccessLost };
}
