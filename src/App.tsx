import { useCallback, useEffect, useRef, useState } from 'react';
import StationLoginPage from './components/stationLoginPage';
import RegisterWorkspace from './components/registerWorkspace';
import PwaUpdatePrompt from './components/pwaUpdatePrompt';
import {
  cacheApprovedStation,
  getDeviceIdentity,
  type DeviceIdentity,
} from './lib/deviceIdentity';
import { registerAndAuthenticateDevice } from './lib/serverApi';
import type { StationRecord } from './lib/registerTypes';

type DeviceGateStatus =
  | 'connecting'
  | 'pending'
  | 'approved'
  | 'revoked'
  | 'offline'
  | 'error';

interface DeviceGateState {
  status: DeviceGateStatus;
  deviceId?: string;
  station?: StationRecord;
  message?: string;
}

export default function App() {
  const [gate, setGate] = useState<DeviceGateState>({ status: 'connecting' });
  const identityReference = useRef<DeviceIdentity | undefined>(undefined);
  const [sessionToken, setSessionToken] = useState<string>();
  const [isRegisterOpen, setIsRegisterOpen] = useState(false);

  const refreshDevice = useCallback(async () => {
    setGate((current) => ({ ...current, status: 'connecting', message: undefined }));
    let identity = identityReference.current;
    try {
      identity ??= await getDeviceIdentity();
      identityReference.current = identity;
    } catch (error) {
      setGate({
        status: 'error',
        message: error instanceof Error ? error.message : String(error),
      });
      return;
    }

    try {
      const result = await registerAndAuthenticateDevice(identity);
      if (result.status !== 'approved') {
        setSessionToken(undefined);
        setIsRegisterOpen(false);
        setGate({ status: result.status, deviceId: result.deviceId });
        return;
      }

      const approvedIdentity = await cacheApprovedStation(
        identity,
        result.session.station,
      );
      identityReference.current = approvedIdentity;
      setSessionToken(result.session.token);
      setGate({
        status: 'approved',
        deviceId: result.deviceId,
        station: result.session.station,
      });
    } catch (error) {
      setSessionToken(undefined);
      if (error instanceof Error && /not approved/i.test(error.message)) {
        setIsRegisterOpen(false);
        setGate({
          status: 'revoked',
          deviceId: identity.deviceId,
          message: error.message,
        });
        return;
      }

      if (identity.station) {
        setGate({
          status: 'offline',
          deviceId: identity.deviceId,
          station: identity.station,
          message: 'Server unavailable. Changes remain saved locally until synchronization resumes.',
        });
        return;
      }
      setGate({
        status: 'error',
        deviceId: identity.deviceId,
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(refreshDevice);
    const retryWhenOnline = () => void refreshDevice();
    const retryWhenVisible = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        void refreshDevice();
      }
    };
    const retryInterval = window.setInterval(() => {
      if (navigator.onLine) void refreshDevice();
    }, 10 * 60 * 1000);
    window.addEventListener('online', retryWhenOnline);
    document.addEventListener('visibilitychange', retryWhenVisible);
    return () => {
      window.clearInterval(retryInterval);
      window.removeEventListener('online', retryWhenOnline);
      document.removeEventListener('visibilitychange', retryWhenVisible);
    };
  }, [refreshDevice]);

  const page =
    gate.station && isRegisterOpen ? (
      <RegisterWorkspace
        key={gate.station.id}
        station={gate.station}
        sessionToken={sessionToken}
        onLogout={() => {
          setIsRegisterOpen(false);
          setSessionToken(undefined);
        }}
      />
    ) : (
      <StationLoginPage
        status={gate.status}
        deviceId={gate.deviceId}
        station={gate.station}
        message={gate.message}
        onOpen={() => setIsRegisterOpen(true)}
        onRetry={() => refreshDevice()}
      />
    );

  return (
    <>
      {page}
      {import.meta.env.MODE !== 'file' && <PwaUpdatePrompt />}
    </>
  );
}