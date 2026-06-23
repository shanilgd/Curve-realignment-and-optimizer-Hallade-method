const { spawn } = require('child_process');
const path = require('path');
const readline = require('readline');
const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const { autoUpdater } = require('electron-updater');
const fs = require('fs');
const XLSX = require('xlsx');

let mainWindow;

let pythonDaemon = null;
let currentOptimizationResolve = null;

function startPythonDaemon() {
    if (pythonDaemon) return;
    
    const scriptPath = app.isPackaged ? path.join(process.resourcesPath, 'python_optimizer.py') : path.join(__dirname, 'python_optimizer.py');
    pythonDaemon = spawn('python', ['-u', scriptPath]);
    
    const rl = readline.createInterface({
        input: pythonDaemon.stdout,
        terminal: false
    });
    
    rl.on('line', (line) => {
        if (currentOptimizationResolve) {
            try {
                const result = JSON.parse(line.trim());
                currentOptimizationResolve(result);
            } catch (err) {
                currentOptimizationResolve({ success: false, error: 'JSON Parse Error: ' + err.message + ' | Raw output: ' + line });
            }
            currentOptimizationResolve = null;
        }
    });
    
    pythonDaemon.stderr.on('data', (data) => {
        console.error(`Python Daemon Stderr: ${data}`);
    });
    
    pythonDaemon.on('close', (code) => {
        console.log(`Python Daemon exited with code ${code}`);
        pythonDaemon = null;
        if (currentOptimizationResolve) {
            currentOptimizationResolve({ success: false, error: `Python daemon crashed (code ${code})` });
            currentOptimizationResolve = null;
        }
    });
}

function stopPythonDaemon() {
    if (pythonDaemon) {
        pythonDaemon.kill();
        pythonDaemon = null;
    }
}

function createWindow() {
    mainWindow = new BrowserWindow({
        width: 1280,
        height: 850,
        frame: false,
        icon: path.join(__dirname, 'icon.png'),
            webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
            preload: path.join(__dirname, 'preload.js')
        }
    });

    mainWindow.loadFile('index.html');
    mainWindow.setMenuBarVisibility(false);
}

app.whenReady().then(() => {
    startPythonDaemon();
    
    // Window control handlers
    ipcMain.on('window-minimize', () => {
        if (mainWindow) mainWindow.minimize();
    });
    
    ipcMain.on('window-maximize', () => {
        if (mainWindow) {
            if (mainWindow.isMaximized()) {
                mainWindow.unmaximize();
            } else {
                mainWindow.maximize();
            }
        }
    });
    
    ipcMain.on('window-close', () => {
        if (mainWindow) mainWindow.close();
    });

    createWindow();

    autoUpdater.checkForUpdatesAndNotify();

    let isManualUpdateCheck = false;

    autoUpdater.autoDownload = false;

    ipcMain.handle('check-for-updates', async () => {
        try {
            if (!app.isPackaged) {
                // Simulate an update in Dev mode for testing
                setTimeout(() => { if(mainWindow && mainWindow.webContents) mainWindow.webContents.send('update-not-available'); }, 1500);
                return { success: true };
            }
            await autoUpdater.checkForUpdates();
            return { success: true };
        } catch (error) {
            return { success: false, error: error.message };
        }
    });

    ipcMain.handle('download-update', async () => {
        if (!app.isPackaged) {
            // Simulate download progress in Dev mode
            let progress = 0;
            const interval = setInterval(() => {
                progress += 10;
                if(mainWindow && mainWindow.webContents) mainWindow.webContents.send('update-progress', progress);
                if (progress >= 100) {
                    clearInterval(interval);
                    if(mainWindow && mainWindow.webContents) mainWindow.webContents.send('update-downloaded');
                }
            }, 500);
            return { success: true };
        }
        autoUpdater.downloadUpdate();
        return { success: true };
    });

    ipcMain.handle('install-update', () => {
        if (!app.isPackaged) {
            app.quit();
            return;
        }
        autoUpdater.quitAndInstall();
    });

    autoUpdater.on('update-available', (info) => {
        if(mainWindow && mainWindow.webContents) mainWindow.webContents.send('update-available', info.version);
    });

    autoUpdater.on('download-progress', (progressObj) => {
        if(mainWindow && mainWindow.webContents) mainWindow.webContents.send('update-progress', progressObj.percent);
    });

    autoUpdater.on('update-downloaded', () => {
        if(mainWindow && mainWindow.webContents) mainWindow.webContents.send('update-downloaded');
    });

    autoUpdater.on('update-not-available', () => {
        if(mainWindow && mainWindow.webContents) mainWindow.webContents.send('update-not-available');
    });

    autoUpdater.on('error', (err) => {
        if(mainWindow && mainWindow.webContents) mainWindow.webContents.send('update-error', err.message || err.toString());
    });



    app.on('activate', function () {
        if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
});

ipcMain.handle('get-version', () => app.getVersion());

app.on('window-all-closed', function () {
    if (process.platform !== 'darwin') app.quit();
});

// IPC Handler to route requests to the persistent Python daemon
ipcMain.handle('run-optimization', async (event, data) => {
    return new Promise((resolve) => {
        if (!pythonDaemon) {
            startPythonDaemon();
        }
        
        if (currentOptimizationResolve) {
            resolve({ success: false, error: 'Another optimization is currently running. Please wait.' });
            return;
        }
        
        currentOptimizationResolve = resolve;
        pythonDaemon.stdin.write(JSON.stringify(data) + '\n');

    });
});

// IPC Handler to open file dialog for Excel import
ipcMain.handle('open-file-dialog', async (event) => {
    const { canceled, filePaths } = await dialog.showOpenDialog({
        properties: ['openFile'],
        filters: [{ name: 'Excel Files', extensions: ['xlsx', 'xls'] }]
    });
    if (canceled) {
        return null;
    } else {
        return filePaths[0];
    }
});

// IPC Handler to save Excel output
ipcMain.handle('save-file-dialog', async (event, defaultName) => {
    const { canceled, filePath } = await dialog.showSaveDialog({
        title: 'Save Realigned Curve',
        defaultPath: defaultName || 'Curve_Realignment_Output.xlsx',
        filters: [{ name: 'Excel Files', extensions: ['xlsx'] }]
    });
    if (canceled) {
        return null;
    } else {
        return filePath;
    }
});

// IPC Handler to parse imported Excel file
ipcMain.handle('read-excel-data', async (event, filePath) => {
    try {
        const workbook = XLSX.readFile(filePath);
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];
        
        const data = [];
        // Dynamically locate the header row (contains "stn" or "station" in Col A and "ver" or "exg" in Col B)
        let headerRow = 0;
        for (let i = 1; i <= 30; i++) {
            const cellA = worksheet[`A${i}`];
            const cellB = worksheet[`B${i}`];
            if (cellA && cellA.v !== undefined && cellA.v !== null) {
                const valA = String(cellA.v).trim().toLowerCase();
                if (valA.includes("stn") || valA.includes("station")) {
                    if (cellB && cellB.v !== undefined && cellB.v !== null) {
                        const valB = String(cellB.v).trim().toLowerCase();
                        if (valB.includes("ver") || valB.includes("exg") || valB.includes("exist") || valB.includes("val")) {
                            headerRow = i;
                            break;
                        }
                    }
                }
            }
        }
        let r = headerRow > 0 ? headerRow + 1 : 5; // Fallback to row 5 if not found
        
        while (true) {
            const stnCell = worksheet[`A${r}`];
            if (!stnCell || stnCell.v === undefined || stnCell.v === null || String(stnCell.v).trim() === "" || String(stnCell.v).trim().toLowerCase() === "total") {
                break;
            }
            const exgCell = worksheet[`B${r}`];
            const proCell = worksheet[`C${r}`];
            data.push({
                stn: String(stnCell.v),
                exg: exgCell && exgCell.v !== undefined ? Number(exgCell.v) || 0 : 0,
                pro: proCell && proCell.v !== undefined ? Number(proCell.v) || 0 : 0
            });
            r++;
        }
        return { success: true, data };
    } catch (e) {
        return { success: false, error: e.message };
    }
});

// IPC Handler to write optimized Excel output
ipcMain.handle('write-excel-data', async (event, filePath, data) => {
    try {
        const wb = XLSX.utils.book_new();
        const wsData = [
            ["TRACK CURVE REALIGNMENT SHEET (HALLADE METHOD)"],
            ["Curve Realignment Output Summary"],
            [],
            ["Stn No", "Existing Versine (B)", "Proposed Versine (C)", "Max Slew In", "Max Slew Out", "Versine Diff (D)", "First Sum (E)", "Second Sum (F)", "Raw Slew (G)", "Linear Correction (H)", "Corrected Slew (I)"]
        ];
        
        data.forEach(row => {
            const getSlewDirection = (slew, exg) => {
                if (Math.abs(slew) < 0.05) return "";
                const isRH = (exg >= 0);
                return slew < 0 ? (isRH ? "R" : "L") : (isRH ? "L" : "R");
            };
            
            const rawSlewDir = getSlewDirection(row.rawSlew, row.exg);
            const rawSlewText = row.rawSlew.toFixed(0) + (rawSlewDir ? ` (${rawSlewDir})` : "");
            
            const corrSlewDir = getSlewDirection(row.corrSlew, row.exg);
            const corrSlewText = row.corrSlew.toFixed(0) + (corrSlewDir ? ` (${corrSlewDir})` : "");
            
            wsData.push([
                row.stn, row.exg, row.pro, row.maxIn || "", row.maxOut || "", row.diff, row.firstSum, row.secondSum, rawSlewText, row.linCorr, corrSlewText
            ]);
        });
        
        const ws = XLSX.utils.aoa_to_sheet(wsData);
        XLSX.utils.book_append_sheet(wb, ws, "Curve Realignment");
        XLSX.writeFile(wb, filePath);
        return { success: true };
    } catch (e) {
        return { success: false, error: e.message };
    }
});

// IPC Handler to download template
ipcMain.handle('download-template', async (event) => {
    const { canceled, filePath } = await dialog.showSaveDialog({
        title: 'Download Excel Template',
        defaultPath: 'Curve_Realignment_Template.xlsx',
        filters: [{ name: 'Excel Files', extensions: ['xlsx'] }]
    });

    if (canceled || !filePath) {
        return { success: false, canceled: true };
    }
    
    try {
        const wb = XLSX.utils.book_new();
        const wsData = [
            ["TRACK CURVE REALIGNMENT SHEET (HALLADE METHOD)"],
            ["Please fill in your station numbers and existing versines below."],
            ["You can include negative stations before the curve and positive stations after."],
            [],
              ["Stn No", "Existing Versine (B)", "Max Slew In", "Max Slew Out"],
              ["-5", "0", "", ""],
              ["-4", "0", "", ""],
              ["-3", "0", "", ""],
              ["-2", "0", "", ""],
              ["-1", "0", "", ""],
              ["0", "5", "", ""],
              ["1", "10", "2", ""],
              ["2", "15", "", ""]
          ];
        
        const ws = XLSX.utils.aoa_to_sheet(wsData);
        XLSX.utils.book_append_sheet(wb, ws, "Template");
        XLSX.writeFile(wb, filePath);
        return { success: true, filePath };
    } catch (e) {
        return { success: false, error: e.message };
    }
});


