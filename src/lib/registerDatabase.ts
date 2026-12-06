import { createEmptyRegisterState, type BankTransfer, type RegisterRow, type RegisterState } from './registerTypes';
import { requestToPromise, settingsStore, transactionToPromise } from './idb';

const databaseName = 'dmrc-earning';
const registerStoreName = 'register';      // per station: row counts, cash counts, detail lists (and data saved by the first versions)
const shiftStoreName = 'shiftRows';        // one record per shift entry row:   [station, date, rowIndex]
const tvmStoreName = 'tvmRows';            // one record per TVM entry row:     [station, date, rowIndex]
const bankStoreName = 'bankTransfers';     // one record per cash-to-bank day:  [station, date]  (amount, slip number, notes)
const syncQueueStoreName = 'syncQueue';    // changes waiting to be sent to the server:   [station, recordId]
const requiredStoreNames = [registerStoreName, shiftStoreName, tvmStoreName, bankStoreName, syncQueueStoreName];
const settingsRecordId = 'settings';       // the one record per station that holds everything except the rows above

// data saved before stations existed was kept under the key 'current'
const legacyStateKey = 'current';
const legacyStationName = 'Noida Electronic City';   // the station that receives that old data
const settingsKeyOfStation = (stationName: string) => `station:${stationName}`;

let databasePromise: Promise<IDBDatabase> | undefined;

// opens the database at its current version (or creates it); the version is raised when a store is missing
function openRequestToPromise(version?: number): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = version ? indexedDB.open(databaseName, version) : indexedDB.open(databaseName);
    request.onupgradeneeded = () => {
      requiredStoreNames.forEach(storeName => {
        if (!request.result.objectStoreNames.contains(storeName)) request.result.createObjectStore(storeName);
      });
    };
    request.onsuccess = () => {
      const openedDatabase = request.result;
      openedDatabase.onversionchange = () => { openedDatabase.close(); databasePromise = undefined; };   // another tab upgrades the database
      resolve(openedDatabase);
    };
    request.onerror = () => reject(new Error(`Could not open the local database: ${request.error?.name} ${request.error?.message}`));
    request.onblocked = () => reject(new Error('The local database is blocked by another open tab or window of this app. Close the other ones and reload.'));
  });
}

async function openDatabaseWithStores(): Promise<IDBDatabase> {
  const database = await openRequestToPromise();
  if (requiredStoreNames.every(storeName => database.objectStoreNames.contains(storeName))) return database;
  const upgradedVersion = database.version + 1;
  database.close();
  return openRequestToPromise(upgradedVersion);
}

function openDatabase(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') return Promise.reject(new Error('IndexedDB is not available in this browser context.'));
  if (databasePromise) return databasePromise;
  const openingPromise = openDatabaseWithStores();
  databasePromise = openingPromise;
  openingPromise.catch(() => { databasePromise = undefined; });   // a failed open can be tried again
  return openingPromise;
}

// ---- what is stored for each station, to save only what changed ----
interface StoredRecord { storeName: string; key: IDBValidKey; serializedValue: string }
const savedRecordsOfStation = new Map<string, Map<string, StoredRecord>>();

// every record of the state, ready to be put into the stores
function recordsOfState(stationName: string, state: RegisterState): { recordId: string; storeName: string; key: IDBValidKey; value: unknown }[] {
  const records: { recordId: string; storeName: string; key: IDBValidKey; value: unknown }[] = [];
  const addRows = (storeName: string, rowsByDate: Record<string, Record<number, RegisterRow>>) =>
    Object.entries(rowsByDate ?? {}).forEach(([date, rowsByIndex]) => Object.entries(rowsByIndex).forEach(([rowIndex, row]) =>
      records.push({ recordId: `${storeName}|${date}|${rowIndex}`, storeName, key: [stationName, date, Number(rowIndex)], value: row })));
  addRows(shiftStoreName, state.shiftEntries);
  addRows(tvmStoreName, state.tvmEntries);
  Object.entries(state.bankTransfers ?? {}).forEach(([date, transfer]) =>
    records.push({ recordId: `${bankStoreName}|${date}`, storeName: bankStoreName, key: [stationName, date], value: transfer }));
  return records;
}


// ---- changes waiting for the server ----
// Every save also puts the changed records into this queue, in the same transaction, so a change can never be saved without
// being queued. The sync service sends the queue when the server can be reached and removes what the server has accepted.
export interface SyncQueueItem {
  stationName: string;
  recordId: string;
  store: string;               // shiftRows | tvmRows | bankTransfers | settings
  value: unknown;              // null for a deleted record
  deleted: boolean;
  updatedAt: number;           // time of the change in ms; the server keeps the newest one
}
const queueKey = (stationName: string, recordId: string): IDBValidKey => [stationName, recordId];
const stationRangeOf = (stationName: string) => IDBKeyRange.bound([stationName], [stationName, []]);   // every key that starts with the station name

// the settings record of a station: the state without the rows that have a store of their own
const settingsOfState = (state: RegisterState): RegisterState => ({ ...state, shiftEntries: {}, tvmEntries: {}, bankTransfers: {} });
const savedSettingsOfStation = new Map<string, string>();   // what the settings record held at the last read or save

// the data of one station (undefined when nothing was saved for it yet)
export async function readRegisterState(stationName: string): Promise<RegisterState | undefined> {
  const database = await openDatabase();
  const transaction = database.transaction(requiredStoreNames, 'readonly');
  const stationRange = stationRangeOf(stationName);
  const shiftStore = transaction.objectStore(shiftStoreName), tvmStore = transaction.objectStore(tvmStoreName), bankStore = transaction.objectStore(bankStoreName);
  const registerStore = transaction.objectStore(registerStoreName);

  const [stationSettings, legacySettings, shiftKeys, shiftValues, tvmKeys, tvmValues, bankKeys, bankValues] = await Promise.all([
    requestToPromise(registerStore.get(settingsKeyOfStation(stationName))) as Promise<RegisterState | undefined>,
    stationName === legacyStationName ? (requestToPromise(registerStore.get(legacyStateKey)) as Promise<RegisterState | undefined>) : Promise.resolve(undefined),
    requestToPromise(shiftStore.getAllKeys(stationRange)), requestToPromise(shiftStore.getAll(stationRange)),
    requestToPromise(tvmStore.getAllKeys(stationRange)), requestToPromise(tvmStore.getAll(stationRange)),
    requestToPromise(bankStore.getAllKeys(stationRange)), requestToPromise(bankStore.getAll(stationRange)),
  ]);

  const savedSettings = stationSettings ?? legacySettings;      // the first versions kept everything in these
  const hasRecords = shiftKeys.length + tvmKeys.length + bankKeys.length > 0;
  if (!savedSettings && !hasRecords) return undefined;

  // remember what the record stores hold now, so the next save sends only the changes
  const knownRecords = new Map<string, StoredRecord>();
  const state: RegisterState = { ...createEmptyRegisterState(), ...(savedSettings ?? {}) };
  if (savedSettings && !savedSettings.rowCountsInitialized) {
    state.shiftRowCount = 12;
    state.tvmRowCount = 12;
    state.rowCountsInitialized = true;
  }
  if (hasRecords) { state.shiftEntries = {}; state.tvmEntries = {}; state.bankTransfers = {}; }   // the records win over data kept by older versions

  const readRows = (keys: IDBValidKey[], values: unknown[], storeName: string, target: Record<string, Record<number, RegisterRow>>) =>
    keys.forEach((key, position) => {
      const [, date, rowIndex] = key as [string, string, number];
      (target[date] ??= {})[rowIndex] = values[position] as RegisterRow;
      knownRecords.set(`${storeName}|${date}|${rowIndex}`, { storeName, key, serializedValue: JSON.stringify(values[position]) });
    });
  readRows(shiftKeys, shiftValues, shiftStoreName, state.shiftEntries);
  readRows(tvmKeys, tvmValues, tvmStoreName, state.tvmEntries);
  bankKeys.forEach((key, position) => {
    const [, date] = key as [string, string];
    state.bankTransfers[date] = bankValues[position] as BankTransfer;
    knownRecords.set(`${bankStoreName}|${date}`, { storeName: bankStoreName, key, serializedValue: JSON.stringify(bankValues[position]) });
  });
  savedRecordsOfStation.set(stationName, knownRecords);
  savedSettingsOfStation.set(stationName, JSON.stringify(settingsOfState(state)));
  return state;
}

// saves the changes of the state in one transaction: all of it is saved, or none of it
export async function writeRegisterState(stationName: string, state: RegisterState): Promise<void> {
  const database = await openDatabase();
  const knownRecords = savedRecordsOfStation.get(stationName) ?? new Map<string, StoredRecord>();
  const nextRecords = new Map<string, StoredRecord>();
  const changedAt = Date.now();

  const transaction = database.transaction(requiredStoreNames, 'readwrite');
  const finished = transactionToPromise(transaction);
  const queueStore = transaction.objectStore(syncQueueStoreName);
  const queueChange = (recordId: string, storeName: string, value: unknown, deleted: boolean) =>
    queueStore.put({ stationName, recordId, store: storeName, value: deleted ? null : value, deleted, updatedAt: changedAt } satisfies SyncQueueItem, queueKey(stationName, recordId));

  recordsOfState(stationName, state).forEach(({ recordId, storeName, key, value }) => {
    const serializedValue = JSON.stringify(value);
    nextRecords.set(recordId, { storeName, key, serializedValue });
    if (knownRecords.get(recordId)?.serializedValue === serializedValue) return;
    transaction.objectStore(storeName).put(value, key);
    queueChange(recordId, storeName, value, false);
  });
  knownRecords.forEach((record, recordId) => {            // records that no longer exist
    if (nextRecords.has(recordId)) return;
    transaction.objectStore(record.storeName).delete(record.key);
    queueChange(recordId, record.storeName, null, true);
  });
  // the settings record holds everything except the records above
  const settings = settingsOfState(state);
  const serializedSettings = JSON.stringify(settings);
  transaction.objectStore(registerStoreName).put(settings, settingsKeyOfStation(stationName));
  if (savedSettingsOfStation.get(stationName) !== serializedSettings) queueChange(settingsRecordId, settingsRecordId, settings, false);

  await finished;
  savedRecordsOfStation.set(stationName, nextRecords);
  savedSettingsOfStation.set(stationName, serializedSettings);
}

// ---- reading and clearing the queue (used by syncService) ----

// the oldest changes of a station that were not sent yet
export async function readSyncBatch(stationName: string, limit: number): Promise<SyncQueueItem[]> {
  const database = await openDatabase();
  const store = database.transaction(syncQueueStoreName, 'readonly').objectStore(syncQueueStoreName);
  const items = await requestToPromise(store.getAll(stationRangeOf(stationName), limit)) as SyncQueueItem[];
  return items.sort((first, second) => first.updatedAt - second.updatedAt);
}

export async function countPendingChanges(stationName: string): Promise<number> {
  const database = await openDatabase();
  return requestToPromise(database.transaction(syncQueueStoreName, 'readonly').objectStore(syncQueueStoreName).count(stationRangeOf(stationName)));
}

// removes sent changes from the queue; a record that was changed again while it was being sent stays queued
export async function markSynced(sentItems: SyncQueueItem[]): Promise<void> {
  const database = await openDatabase();
  const transaction = database.transaction(syncQueueStoreName, 'readwrite');
  const finished = transactionToPromise(transaction);
  const queueStore = transaction.objectStore(syncQueueStoreName);
  sentItems.forEach(sent => {
    const key = queueKey(sent.stationName, sent.recordId);
    const request = queueStore.get(key);
    request.onsuccess = () => { if ((request.result as SyncQueueItem | undefined)?.updatedAt === sent.updatedAt) queueStore.delete(key); };
  });
  await finished;
}

// The first time a station syncs, everything that was saved before the server existed is queued once.
export async function queueExistingRecordsOnce(stationName: string): Promise<void> {
  const flagKey = `syncSeeded:${stationName}`;
  if (await settingsStore.get<boolean>(flagKey)) return;
  const state = await readRegisterState(stationName);
  if (state) {
    const database = await openDatabase();
    const transaction = database.transaction(syncQueueStoreName, 'readwrite');
    const finished = transactionToPromise(transaction);
    const queueStore = transaction.objectStore(syncQueueStoreName);
    const changedAt = Date.now();
    const put = (recordId: string, store: string, value: unknown) =>
      queueStore.put({ stationName, recordId, store, value, deleted: false, updatedAt: changedAt } satisfies SyncQueueItem, queueKey(stationName, recordId));
    recordsOfState(stationName, state).forEach(({ recordId, storeName, value }) => put(recordId, storeName, value));
    put(settingsRecordId, settingsRecordId, settingsOfState(state));
    await finished;
  }
  await settingsStore.set(flagKey, true);
}
