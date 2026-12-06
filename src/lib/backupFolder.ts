import type { RegisterState } from './registerTypes';
import { settingsStore } from './idb';

// Browsers other than Chrome and Edge cannot write into a folder of the user's choice
export const isFolderBackupSupported = typeof window !== 'undefined' && 'showDirectoryPicker' in window;

// the few parts of the File System Access API that are used here
interface BackupFolderHandle {
  name: string;
  queryPermission(options: { mode: 'readwrite' }): Promise<PermissionState>;
  requestPermission(options: { mode: 'readwrite' }): Promise<PermissionState>;
  getFileHandle(fileName: string, options: { create: boolean }): Promise<{ createWritable(): Promise<{ write(text: string): Promise<void>; close(): Promise<void> }> }>;
  removeEntry(fileName: string): Promise<void>;
  values(): AsyncIterable<{ kind: string; name: string }>;
}

const folderHandleKey = 'backupFolderHandle';
const lastBackupTimeKey = 'lastBackupTime';
export const backupIntervalDays = 1;
const backupFilesKept = 12;

export const readBackupFolder = () => settingsStore.get<BackupFolderHandle>(folderHandleKey);
export const readLastBackupTime = () => settingsStore.get<string>(lastBackupTimeKey);

// the user picks the folder once (for example D:\EarningBackups)
export async function chooseBackupFolder(): Promise<BackupFolderHandle> {
  const pickFolder = (window as unknown as { showDirectoryPicker: (options: { id: string; mode: 'readwrite' }) => Promise<BackupFolderHandle> }).showDirectoryPicker;
  const folder = await pickFolder.call(window, { id: 'earning-register-backup', mode: 'readwrite' });
  await settingsStore.set(folderHandleKey, folder);
  return folder;
}

// true when the app may write now; asking the user needs a click (askUser = true)
export async function hasFolderPermission(folder: BackupFolderHandle, askUser: boolean): Promise<boolean> {
  if ((await folder.queryPermission({ mode: 'readwrite' })) === 'granted') return true;
  return askUser && (await folder.requestPermission({ mode: 'readwrite' })) === 'granted';
}

export const isBackupDue = (lastBackupTime: string | undefined) =>
  !lastBackupTime || Date.now() - new Date(lastBackupTime).getTime() >= backupIntervalDays * 24 * 60 * 60 * 1000;

// writes one backup file, e.g. "Noida Electronic City-backup-2026-10-18.json", and keeps the newest 12 files of that station
export async function writeBackupFile(folder: BackupFolderHandle, stationName: string, state: RegisterState): Promise<string> {
  const filePrefix = `${stationName}-backup-`;
  const fileName = `${filePrefix}${new Date().toISOString().slice(0, 10)}.json`;
  const fileHandle = await folder.getFileHandle(fileName, { create: true });
  const writer = await fileHandle.createWritable();
  await writer.write(JSON.stringify({ station: stationName, exportedAt: new Date().toISOString(), data: state }, null, 2));
  await writer.close();
  await settingsStore.set(lastBackupTimeKey, new Date().toISOString());

  const oldFiles: string[] = [];
  for await (const entry of folder.values()) if (entry.kind === 'file' && entry.name.startsWith(filePrefix)) oldFiles.push(entry.name);
  oldFiles.sort();                                                              // file names hold the date, so this is oldest first
  for (const oldFileName of oldFiles.slice(0, Math.max(0, oldFiles.length - backupFilesKept))) await folder.removeEntry(oldFileName);
  return fileName;
}