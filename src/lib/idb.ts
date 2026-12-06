// small helpers shared by every file that talks to IndexedDB

export const requestToPromise = <Result>(request: IDBRequest<Result>) =>
  new Promise<Result>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('A database request failed.'));
  });

// resolves when a transaction has been committed, rejects when it fails or is cancelled
export const transactionToPromise = (transaction: IDBTransaction) =>
  new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error('A database transaction failed.'));
    transaction.onabort = () => reject(transaction.error ?? new Error('A database transaction was cancelled.'));
  });

// a database with one store, used like a map: get / set / remove by key
function createKeyValueStore(databaseName: string, storeName: string) {
  let databasePromise: Promise<IDBDatabase> | undefined;
  const open = () => {
    databasePromise ??= new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(databaseName, 1);
      request.onupgradeneeded = () => { request.result.createObjectStore(storeName); };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => { databasePromise = undefined; reject(request.error); };
    });
    return databasePromise;
  };
  const run = async <Result>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<Result>) => {
    const database = await open();
    const transaction = database.transaction(storeName, mode);
    const finished = transactionToPromise(transaction);   // listen before the request runs, so the end of the transaction cannot be missed
    finished.catch(() => undefined);                       // a failed request is reported below; do not report it twice
    const result = await requestToPromise(action(transaction.objectStore(storeName)));
    await finished;
    return result;
  };
  return {
    get: <Value>(key: string) => run('readonly', store => store.get(key) as IDBRequest<Value | undefined>),
    set: (key: string, value: unknown) => run('readwrite', store => store.put(value, key)).then(() => undefined),
    remove: (key: string) => run('readwrite', store => store.delete(key)).then(() => undefined),
  };
}

// small settings of this computer: backup folder, device key, station session, sync flags
// (a database of its own, so the register database stays untouched)
export const settingsStore = createKeyValueStore('dmrc-earning-settings', 'settings');
