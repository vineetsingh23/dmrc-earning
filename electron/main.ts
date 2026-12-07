import { app, BrowserWindow, dialog } from 'electron'
import { machineIdSync } from "node-machine-id";
import * as path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const ALLOWED_MACHINE_IDS: string[] = [
    '048b0d6a-c4ad-40a9-a526-0b7fa60cf335'
];

function isAuthorizedPC(): boolean {
    const currentMachineId = machineIdSync(true);
    return ALLOWED_MACHINE_IDS.includes(currentMachineId);
}

app.whenReady().then(() => {
    if (!isAuthorizedPC()) {
        dialog.showErrorBox(
            'Unauthorized Device',
            `This application is not licensed to run on this PC. \nDevice ID: ${machineIdSync(true)}`
        );

        app.quit();
        return;
    }

    const mainWindow = new BrowserWindow({
        width: 1024,
        height: 768,
        webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
        },
    });
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
});