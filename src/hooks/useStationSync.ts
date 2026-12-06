import { useCallback, useEffect, useRef, useState } from 'react';
import { isServerEnabled } from '../lib/apiConfig';
import { countPendingChanges, queueExistingRecordsOnce } from '../lib/registerDatabase';
import { pushPendingChanges } from '../lib/syncService';
import type { SaveStatus } from './useRegisterData';

export type SyncState = 'disabled' | 'synced' | 'pending' | 'syncing' | 'offline' | 'access-lost' | 'error';
export interface StationSyncStatus { syncState: SyncState; pendingCount: number; lastSyncedAt: number | undefined; syncNow: () => void }

const retryEveryMs = 60_000;       // while changes are waiting, try again every minute
const waitAfterSaveMs = 2_000;     // let a burst of edits finish before sending

// Sends the station's saved changes to the server whenever it can be reached: after saving, when the connection
// comes back, when the app opens, and every minute while something is waiting. Without a server it does nothing.
export function useStationSync(stationName: string, isLoaded: boolean, saveStatus: SaveStatus, onAccessLost: () => void): StationSyncStatus {
  const [syncState, setSyncState] = useState<SyncState>(isServerEnabled ? 'pending' : 'disabled');
  const [pendingCount, setPendingCount] = useState(0);
  const [lastSyncedAt, setLastSyncedAt] = useState<number>();
  const isRunning = useRef(false);
  const runAgain = useRef(false);
  const accessLostHandler = useRef(onAccessLost);
  useEffect(() => { accessLostHandler.current = onAccessLost; }, [onAccessLost]);

  const syncNow = useCallback(async () => {
    if (!isServerEnabled || !isLoaded) return;
    if (isRunning.current) { runAgain.current = true; return; }       // a change arrived during sending: go once more afterwards
    isRunning.current = true;
    try {
      do {
        runAgain.current = false;
        setSyncState('syncing');
        await queueExistingRecordsOnce(stationName);
        const result = await pushPendingChanges(stationName);
        setPendingCount(await countPendingChanges(stationName));
        if (result.status === 'done') { setSyncState('synced'); setLastSyncedAt(Date.now()); }
        else if (result.status === 'access-lost') { setSyncState('access-lost'); accessLostHandler.current(); return; }
        else setSyncState('offline');
      } while (runAgain.current);
    } catch (error) {
      console.error(error);
      setSyncState('error');
    } finally {
      isRunning.current = false;
    }
  }, [isLoaded, stationName]);

  // when the register has loaded and whenever the connection returns
  useEffect(() => {
    if (!isServerEnabled || !isLoaded) return;
    void syncNow();
    const onOnline = () => void syncNow();
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [isLoaded, syncNow]);

  // shortly after every local save
  useEffect(() => {
    if (!isServerEnabled || !isLoaded || saveStatus !== 'saved') return;
    const timeoutId = window.setTimeout(() => void syncNow(), waitAfterSaveMs);
    return () => window.clearTimeout(timeoutId);
  }, [isLoaded, saveStatus, syncNow]);

  // retry while the server could not be reached
  useEffect(() => {
    if (!isServerEnabled || !isLoaded || (syncState !== 'offline' && syncState !== 'error')) return;
    const intervalId = window.setInterval(() => void syncNow(), retryEveryMs);
    return () => window.clearInterval(intervalId);
  }, [isLoaded, syncState, syncNow]);

  return { syncState, pendingCount, lastSyncedAt, syncNow: () => void syncNow() };
}
