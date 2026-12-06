import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createEmptyRegisterState, type RegisterState } from "../lib/registerTypes";
import {
  readRegisterState,
  readRegisterSyncMetadata,
  writeRegisterState,
  writeRegisterSyncMetadata,
  type RegisterSyncMetadata,
} from "../lib/registerDatabase";
import {
  readRemoteRegisterState,
  ServerApiError,
  writeRemoteRegisterState,
} from "../lib/serverApi";

export type SaveStatus = "loading" | "saving" | "saved" | "error";
export type SyncStatus =
  | "offline"
  | "syncing"
  | "synced"
  | "conflict"
  | "error";

function stableStringify(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(stableStringify).join(",")}]`;
  }
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stableStringify(record[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

export function useRegisterData(
  stationName: string,
  sessionToken?: string,
) {
  const [registerState, setRegisterState] = useState<RegisterState>(
    createEmptyRegisterState,
  );
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("loading");
  const [storageError, setStorageError] = useState<string>();
  const [syncStatus, setSyncStatus] = useState<SyncStatus>("offline");
  const [syncError, setSyncError] = useState<string>();
  const [loadedStationName, setLoadedStationName] = useState<string>();
  const [hasLoadedState, setHasLoadedState] = useState(false);
  const latestStateReference = useRef(registerState);
  const syncMetadataReference = useRef<RegisterSyncMetadata | undefined>(
    undefined,
  );
  const localStateExistsReference = useRef(false);
  const dirtyReference = useRef(false);
  const syncPromiseReference = useRef<Promise<void> | undefined>(undefined);
  const isLoaded = loadedStationName === stationName && hasLoadedState;
  const storageStatus =
    loadedStationName === stationName ? saveStatus : "loading";

  useLayoutEffect(() => {
    latestStateReference.current = registerState;
  }, [registerState]);

  useEffect(() => {
    let isStillCurrent = true;

    void Promise.all([
      readRegisterState(stationName),
      readRegisterSyncMetadata(stationName),
    ])
      .then(([savedState, syncMetadata]) => {
        if (!isStillCurrent) return;
        const nextState = savedState ?? createEmptyRegisterState();
        syncMetadataReference.current = syncMetadata;
        localStateExistsReference.current = savedState !== undefined;
        dirtyReference.current = syncMetadata?.dirty ?? false;
        latestStateReference.current = nextState;
        setRegisterState(nextState);
        setStorageError(undefined);
        setLoadedStationName(stationName);
        setHasLoadedState(true);
        setSaveStatus("saved");
      })
      .catch((error: unknown) => {
        console.error(error);
        if (!isStillCurrent) return;
        setStorageError(error instanceof Error ? error.message : String(error));
        setLoadedStationName(stationName);
        setHasLoadedState(false);
        setSaveStatus("error");
      });

    void navigator.storage?.persist?.();
    return () => {
      isStillCurrent = false;
    };
  }, [stationName]);

  useEffect(() => {
    if (!isLoaded) return;
    const delayedSave = window.setTimeout(async () => {
      setSaveStatus("saving");
      try {
        const metadata = syncMetadataReference.current;
        await writeRegisterState(
          stationName,
          registerState,
          metadata
            ? { ...metadata, dirty: dirtyReference.current }
            : undefined,
        );
        localStateExistsReference.current = true;
        setStorageError(undefined);
        setSaveStatus("saved");
      } catch (error) {
        console.error(error);
        setStorageError(error instanceof Error ? error.message : String(error));
        setSaveStatus("error");
      }
    }, 500);
    return () => window.clearTimeout(delayedSave);
  }, [isLoaded, registerState, stationName]);

  const synchronize = useCallback(async () => {
    if (!isLoaded || !sessionToken || !navigator.onLine) {
      if (isLoaded) setSyncStatus("offline");
      return;
    }
    if (saveStatus !== "saved") return;
    if (syncPromiseReference.current) return syncPromiseReference.current;

    const operation = (async () => {
      setSyncStatus("syncing");
      setSyncError(undefined);
      try {
        const remote = await readRemoteRegisterState(sessionToken);
        let metadata =
          syncMetadataReference.current ??
          (await readRegisterSyncMetadata(stationName));
        let localState = latestStateReference.current;
        const localExists = localStateExistsReference.current;

        if (!metadata) {
          if (remote.state && localExists) {
            if (stableStringify(localState) !== stableStringify(remote.state)) {
              throw new ServerApiError(
                "Local and server data both exist but have no shared sync history. Local data was kept; contact the administrator to reconcile it.",
                409,
                "INITIAL_DATA_CONFLICT",
                remote.revision,
              );
            }
            metadata = { revision: remote.revision, dirty: false };
          } else if (remote.state && !localExists) {
            localState = remote.state;
            metadata = { revision: remote.revision, dirty: false };
            latestStateReference.current = localState;
            dirtyReference.current = false;
            setRegisterState(localState);
            await writeRegisterState(stationName, localState, metadata);
            localStateExistsReference.current = true;
          } else if (!remote.state && localExists) {
            metadata = { revision: 0, dirty: true };
          } else {
            metadata = { revision: 0, dirty: false };
          }
          syncMetadataReference.current = metadata;
          await writeRegisterSyncMetadata(stationName, metadata);
        }

        if (remote.revision < metadata.revision) {
          throw new ServerApiError(
            "The server revision is older than this PC's last synchronized revision. Local data was kept.",
            409,
            "REVISION_ROLLBACK",
            remote.revision,
          );
        }

        if (remote.revision > metadata.revision) {
          if (dirtyReference.current || metadata.dirty) {
            throw new ServerApiError(
              "Another PC saved this station while local edits were pending. Local data was kept and not uploaded.",
              409,
              "STALE_REVISION",
              remote.revision,
            );
          }
          if (remote.state) {
            localState = remote.state;
            latestStateReference.current = localState;
            setRegisterState(localState);
            metadata = { revision: remote.revision, dirty: false };
            syncMetadataReference.current = metadata;
            dirtyReference.current = false;
            await writeRegisterState(stationName, localState, metadata);
            localStateExistsReference.current = true;
          }
        } else if (dirtyReference.current || metadata.dirty) {
          const stateToUpload = latestStateReference.current;
          await writeRegisterState(stationName, stateToUpload, {
            ...metadata,
            dirty: true,
          });
          localStateExistsReference.current = true;
          const result = await writeRemoteRegisterState(
            sessionToken,
            metadata.revision,
            stateToUpload,
          );
          const changedDuringSync =
            latestStateReference.current !== stateToUpload;
          metadata = {
            revision: result.revision,
            dirty: changedDuringSync,
          };
          syncMetadataReference.current = metadata;
          dirtyReference.current = changedDuringSync;
          await writeRegisterState(
            stationName,
            latestStateReference.current,
            metadata,
          );
          localStateExistsReference.current = true;
        } else {
          syncMetadataReference.current = metadata;
          dirtyReference.current = false;
          if (!localExists) {
            await writeRegisterSyncMetadata(stationName, metadata);
          }
        }

        setSyncStatus("synced");
      } catch (error) {
        if (error instanceof ServerApiError && error.status === 409) {
          setSyncStatus("conflict");
          setSyncError(error.message);
          return;
        }
        setSyncStatus("error");
        setSyncError(error instanceof Error ? error.message : String(error));
      }
    })();

    syncPromiseReference.current = operation;
    try {
      await operation;
    } finally {
      syncPromiseReference.current = undefined;
    }
  }, [isLoaded, saveStatus, sessionToken, stationName]);

  useEffect(() => {
    if (!isLoaded || saveStatus !== "saved") return;
    void Promise.resolve().then(synchronize);
    const runWhenOnline = () => void synchronize();
    const runWhenVisible = () => {
      if (document.visibilityState === "visible") void synchronize();
    };
    const interval = window.setInterval(() => void synchronize(), 30_000);
    window.addEventListener("online", runWhenOnline);
    document.addEventListener("visibilitychange", runWhenVisible);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("online", runWhenOnline);
      document.removeEventListener("visibilitychange", runWhenVisible);
    };
  }, [isLoaded, saveStatus, synchronize]);

  useEffect(() => {
    if (!isLoaded) return;
    const saveBeforeLeaving = () => {
      if (document.visibilityState !== "hidden") return;
      const metadata = syncMetadataReference.current;
      void writeRegisterState(
        stationName,
        latestStateReference.current,
        metadata ? { ...metadata, dirty: dirtyReference.current } : undefined,
      ).catch((error: unknown) => console.error(error));
    };
    document.addEventListener("visibilitychange", saveBeforeLeaving);
    window.addEventListener("pagehide", saveBeforeLeaving);
    return () => {
      document.removeEventListener("visibilitychange", saveBeforeLeaving);
      window.removeEventListener("pagehide", saveBeforeLeaving);
    };
  }, [isLoaded, stationName]);

  const updateRegisterState = useCallback(
    (applyChange: (draftState: RegisterState) => void) => {
      if (isLoaded) setSaveStatus("saving");
      setRegisterState((previousState) => {
        const draftState = structuredClone(previousState);
        applyChange(draftState);
        return draftState;
      });
      if (isLoaded) {
        dirtyReference.current = true;
        syncMetadataReference.current = {
          revision: syncMetadataReference.current?.revision ?? 0,
          dirty: true,
        };
      }
    },
    [isLoaded],
  );

  return {
    registerState,
    updateRegisterState,
    storageStatus,
    storageError,
    syncStatus,
    syncError,
    isLoaded,
  };
}
