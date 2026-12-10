const { spawn } = require('child_process');
const path = require('path');
const readline = require('readline');
const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const { autoUpdater } = require('electron-updater');
const fs = require('fs');
const XLSX = require('xlsx');
const ExcelJS = require('exceljs');

let mainWindow;

let pythonDaemon = null;
let currentOptimizationResolve = null;

function startPythonDaemon() {
    if (pythonDaemon) return;
    
    if (app.isPackaged) {
        // Run the standalone bundled Python executable
        const exePath = path.join(process.resourcesPath, 'python_optimizer.exe');
        pythonDaemon = spawn(exePath, []);
    } else {
        // Run using standard python installation in dev mode
        const scriptPath = path.join(__dirname, 'python_optimizer.py');
        pythonDaemon = spawn('python', ['-u', scriptPath]);
    }
    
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
    mainWindow.center();
    mainWindow.show();
    mainWindow.focus();
    mainWindow.setAlwaysOnTop(true); // Force to front temporarily
    setTimeout(() => {
        if(mainWindow) mainWindow.setAlwaysOnTop(false);
    }, 2000);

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
                setTimeout(() => { if(mainWindow && mainWindow.webContents) mainWindow.webContents.send('update-available', '1.5.0'); }, 1500);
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


// IPC Handler to export tamping data as styled Excel using ExcelJS
ipcMain.handle('export-tamping-excel', async (event, data) => {
    const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
        title: 'Export Tamping Machine Data',
        defaultPath: 'Tamping_Machine_Data.xlsx',
        filters: [{ name: 'Excel Files', extensions: ['xlsx'] }]
    });
    
    if (canceled || !filePath) {
        return { success: false, canceled: true };
    }
    
    try {
        const workbook = new ExcelJS.Workbook();
        const ws = workbook.addWorksheet('Tamping Data');
        
        // Define columns
        ws.columns = [
            { header: 'Station No.', key: 'stn', width: 14 },
            { header: 'Existing Versine (mm)', key: 'exg', width: 22 },
            { header: 'Proposed Versine (mm)', key: 'pro', width: 22 },
            { header: 'Slew (mm)', key: 'slew', width: 16 },
            { header: 'Tamping Versine (mm)', key: 'tamping', width: 22 },
            { header: 'SE (mm)', key: 'se', width: 16 }
        ];
        
        // Style header row
        const headerRow = ws.getRow(1);
        headerRow.eachCell((cell) => {
            cell.font = { bold: true, size: 11, color: { argb: 'FFFFFFFF' } };
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A5F' } };
            cell.alignment = { horizontal: 'center', vertical: 'middle' };
            cell.border = {
                top: { style: 'thin' },
                bottom: { style: 'thin' },
                left: { style: 'thin' },
                right: { style: 'thin' }
            };
        });
        headerRow.height = 22;        // Determine global curve direction to prevent arrow flipping on local negative versines
        let tampingIsRH = true;
        if (data.curveDirMode === 'LH') {
            tampingIsRH = false;
        } else if (data.curveDirMode === 'AUTO' || !data.curveDirMode) {
            const sumExg = data.rows.reduce((s, r) => s + (r.exg === '' || r.exg === undefined ? 0 : Number(r.exg)), 0);
            tampingIsRH = sumExg >= 0;
        } else if (data.curveDirMode === 'RH') {
            tampingIsRH = true;
        }

        
        // Add data rows
        data.rows.forEach((row, idx) => {
            const slewR = Math.round(row.slewNum);
            const absSR = Math.abs(slewR);
            let slewText = '0';
            if (absSR > 0) {
                const dir = slewR < 0 ? (tampingIsRH ? "R" : "L") : (tampingIsRH ? "L" : "R");
                if (dir === 'L') {
                    slewText = '\u25C4 ' + absSR;
                } else {
                    slewText = absSR + ' \u25BA';
                }
            }
            
            const excelRow = ws.addRow({
                stn: row.stn,
                exg: row.exg === '' ? '' : Number(row.exg),
                pro: row.pro === '' ? '' : Number(row.pro),
                slew: slewText,
                tamping: row.tamping === '' ? '' : Number(row.tamping),
                se: row.se === '' ? '' : (row.se !== undefined && row.se !== '-' ? Number(row.se) : '-')
            });
            
            // Center align all cells
            excelRow.eachCell({ includeEmpty: true }, (cell, colNumber) => {
                cell.alignment = { horizontal: 'center', vertical: 'middle' };
                cell.border = {
                    top: { style: 'thin', color: { argb: 'FFD0D0D0' } },
                    bottom: { style: 'thin', color: { argb: 'FFD0D0D0' } },
                    left: { style: 'thin', color: { argb: 'FFD0D0D0' } },
                    right: { style: 'thin', color: { argb: 'FFD0D0D0' } }
                };
                if ([2, 3, 4].includes(colNumber)) {
                    cell.numFmt = '0.0';
                }
            });
            
            // Standard station rows: bold + light blue background
            if (row.isStandard) {
                excelRow.eachCell({ includeEmpty: true }, (cell) => {
                    cell.font = { bold: true, size: 10 };
                    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEBF5FB' } };
                });
            }
        });
        
        await workbook.xlsx.writeFile(filePath);
        return { success: true, filePath };
    } catch (e) {
        return { success: false, error: e.message };
    }
});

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
    const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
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

        // Map supported columns dynamically from the detected header row
        let colStn = 0;
        let colExg = 1;
        let colPro = 2;
        let colMaxIn = -1;
        let colMaxOut = -1;

        if (headerRow > 0) {
            let foundPro = false;
            for (let c = 0; c < 12; c++) {
                const colLetter = XLSX.utils.encode_col(c);
                const cell = worksheet[`${colLetter}${headerRow}`];
                if (!cell || cell.v === undefined || cell.v === null) continue;
                const h = String(cell.v).trim().toLowerCase();
                if (h.includes("stn") || h.includes("station")) {
                    colStn = c;
                } else if (h.includes("exg") || h.includes("exist")) {
                    colExg = c;
                } else if (h.includes("pro") && !h.includes("diff")) {
                    colPro = c;
                    foundPro = true;
                } else if (h.includes("in") && (h.includes("slew") || h.includes("max"))) {
                    colMaxIn = c;
                } else if (h.includes("out") && (h.includes("slew") || h.includes("max"))) {
                    colMaxOut = c;
                }
            }
            // Support legacy templates where Col C header was blank and Max Slew In/Out occupied Cols D/E
            if (!foundPro && (colMaxIn === 2 || colMaxOut === 2)) {
                colPro = -1;
            }
        }

        let r = headerRow > 0 ? headerRow + 1 : 5; // Fallback to row 5 if not found
        const getCell = (colIdx, rowNum) => {
            if (colIdx < 0) return null;
            return worksheet[`${XLSX.utils.encode_col(colIdx)}${rowNum}`] || null;
        };

        while (true) {
            const stnCell = getCell(colStn, r);
            if (!stnCell || stnCell.v === undefined || stnCell.v === null || String(stnCell.v).trim() === "" || String(stnCell.v).trim().toLowerCase() === "total") {
                break;
            }
            const exgCell = getCell(colExg, r);
            const proCell = getCell(colPro, r);
            const maxInCell = getCell(colMaxIn, r);
            const maxOutCell = getCell(colMaxOut, r);

            const maxInVal = (maxInCell && maxInCell.v !== undefined && maxInCell.v !== null && String(maxInCell.v).trim() !== "")
                ? String(maxInCell.v).trim()
                : "";
            const maxOutVal = (maxOutCell && maxOutCell.v !== undefined && maxOutCell.v !== null && String(maxOutCell.v).trim() !== "")
                ? String(maxOutCell.v).trim()
                : "";

            data.push({
                stn: String(stnCell.v),
                exg: exgCell && exgCell.v !== undefined && String(exgCell.v).trim() !== "" ? Number(exgCell.v) || 0 : 0,
                pro: proCell && proCell.v !== undefined && String(proCell.v).trim() !== "" ? Number(proCell.v) || 0 : 0,
                maxIn: maxInVal,
                maxOut: maxOutVal
            });
            r++;
        }
        return { success: true, data };
    } catch (e) {
        return { success: false, error: e.message };
    }
});

// IPC Handler to save project state (.crp JSON file)
ipcMain.handle('save-project', async (event, projectJson, defaultPath) => {
    const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
        title: 'Save Curve Realignment Project',
        defaultPath: defaultPath || 'Curve_Realignment_Project.crp',
        filters: [
            { name: 'Curve Realignment Project (*.crp)', extensions: ['crp'] },
            { name: 'JSON Files (*.json)', extensions: ['json'] }
        ]
    });

    if (canceled || !filePath) {
        return { success: false, canceled: true };
    }

    try {
        await fs.promises.writeFile(filePath, projectJson, 'utf-8');
        return { success: true, filePath };
    } catch (e) {
        return { success: false, error: e.message };
    }
});

// IPC Handler to open saved project (.crp / .json)
ipcMain.handle('open-project', async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow, {
        title: 'Open Curve Realignment Project',
        properties: ['openFile'],
        filters: [
            { name: 'Curve Realignment Project (*.crp, *.json)', extensions: ['crp', 'json'] }
        ]
    });

    if (canceled || !filePaths || filePaths.length === 0) {
        return { success: false, canceled: true };
    }

    try {
        const filePath = filePaths[0];
        const raw = await fs.promises.readFile(filePath, 'utf-8');
        const data = JSON.parse(raw);
        if (!data || !Array.isArray(data.curveData)) {
            return { success: false, error: 'Invalid project file format (missing curveData).' };
        }
        return { success: true, data, filePath };
    } catch (e) {
        return { success: false, error: e.message };
    }
});

// IPC Handler to write optimized Excel output
ipcMain.handle('write-excel-data', async (event, filePath, data, curveDirMode, curveNum) => {
    try {
        const workbook = new ExcelJS.Workbook();
        const ws = workbook.addWorksheet('Curve Realignment');
        ws.views = [{ showGridLines: true }];
        
        // Define columns and widths
        const widths = [12, 22, 22, 15, 15, 18, 16, 16, 16, 22, 20];
        widths.forEach((w, idx) => {
            ws.getColumn(idx + 1).width = w;
        });
        
        // 1. Title Row
        const titleRow = ws.getRow(1);
        titleRow.getCell(1).value = "TRACK CURVE REALIGNMENT SHEET (HALLADE METHOD)";
        ws.mergeCells('A1:K1');
        titleRow.height = 35;
        
        const titleCell = titleRow.getCell(1);
        titleCell.font = { name: 'Segoe UI', bold: true, size: 14, color: { argb: 'FFFFFFFF' } };
        titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A5F' } };
        titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
        
        // 2. Subtitle Row
        const subtitleRow = ws.getRow(2);
        subtitleRow.getCell(1).value = curveNum ? `Curve Realignment Output Summary - ${curveNum}` : "Curve Realignment Output Summary";
        ws.mergeCells('A2:K2');
        subtitleRow.height = 25;
        
        const subtitleCell = subtitleRow.getCell(1);
        subtitleCell.font = { name: 'Segoe UI', bold: true, size: 11, color: { argb: 'FFFFFFFF' } };
        subtitleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2E5B88' } };
        subtitleCell.alignment = { horizontal: 'center', vertical: 'middle' };
        
        // 3. Blank Row
        ws.getRow(3).height = 15;
        
        // 4. Headers Row
        const headers = [
            "Stn No", 
            "Existing Versine (B)", 
            "Proposed Versine (C)", 
            "Max Slew In", 
            "Max Slew Out", 
            "Versine Diff (D)", 
            "First Sum (E)", 
            "Second Sum (F)", 
            "Raw Slew (G)", 
            "Linear Correction (H)", 
            "Corrected Slew (I)"
        ];
        const headerRow = ws.getRow(4);
        headerRow.values = headers;
        headerRow.height = 28;
        
        headers.forEach((h, colIdx) => {
            const cell = headerRow.getCell(colIdx + 1);
            cell.font = { name: 'Segoe UI', bold: true, size: 10, color: { argb: 'FFFFFFFF' } };
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A5F' } };
            cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
            cell.border = {
                top: { style: 'thin', color: { argb: 'FF000000' } },
                bottom: { style: 'medium', color: { argb: 'FF000000' } },
                left: { style: 'thin', color: { argb: 'FFD0D0D0' } },
                right: { style: 'thin', color: { argb: 'FFD0D0D0' } }
            };
        });        // Determine global curve direction
        let globalIsRH = true;
        if (curveDirMode === 'LH') {
            globalIsRH = false;
        } else if (curveDirMode === 'AUTO' || !curveDirMode) {
            const sumExg = data.reduce((s, r) => s + (r.exg === '' || r.exg === undefined ? 0 : Number(r.exg)), 0);
            globalIsRH = sumExg >= 0;
        } else if (curveDirMode === 'RH') {
            globalIsRH = true;
        }

        
        // Populate data rows
        data.forEach((row, idx) => {
            const rowNum = 5 + idx;
            const excelRow = ws.getRow(rowNum);
            
            const stnVal = isNaN(Number(row.stn)) ? row.stn : Number(row.stn);
            // Store FULL precision values - display rounding is handled by numFmt
            const exgVal = row.exg === '' || row.exg === undefined ? '' : Number(row.exg);
            const proVal = row.pro === '' || row.pro === undefined ? '' : Number(row.pro);
            const maxInVal = row.maxIn === '' || row.maxIn === undefined ? '' : Number(row.maxIn);
            const maxOutVal = row.maxOut === '' || row.maxOut === undefined ? '' : Number(row.maxOut);
            const diffVal = row.diff === '' || row.diff === undefined ? '' : Number(row.diff);
            const firstSumVal = row.firstSum === '' || row.firstSum === undefined ? '' : Number(row.firstSum);
            const secondSumVal = row.secondSum === '' || row.secondSum === undefined ? '' : Number(row.secondSum);
            const linCorrVal = row.linCorr === '' || row.linCorr === undefined ? '' : Number(row.linCorr);
            // Slew: store absolute full-precision value as number (direction shown via numFmt)
            const rawSlewAbs = typeof row.rawSlew === 'number' ? Math.abs(row.rawSlew) : '';
            const corrSlewAbs = typeof row.corrSlew === 'number' ? Math.abs(row.corrSlew) : '';

            excelRow.values = [
                stnVal,
                exgVal,
                proVal,
                maxInVal,
                maxOutVal,
                diffVal,
                firstSumVal,
                secondSumVal,
                rawSlewAbs,
                linCorrVal,
                corrSlewAbs
            ];
            excelRow.height = 20;
            
            excelRow.eachCell({ includeEmpty: true }, (cell, colNumber) => {
                cell.font = { name: 'Segoe UI', size: 10 };
                cell.alignment = { horizontal: 'center', vertical: 'middle' };
                cell.border = {
                    top: { style: 'thin', color: { argb: 'FFD0D0D0' } },
                    bottom: { style: 'thin', color: { argb: 'FFD0D0D0' } },
                    left: { style: 'thin', color: { argb: 'FFD0D0D0' } },
                    right: { style: 'thin', color: { argb: 'FFD0D0D0' } }
                };
                // Versines (B,C), Diff (D), First Sum (E), Second Sum (F): 0.1mm display precision
                if ([2, 3, 6, 7, 8].includes(colNumber)) {
                    cell.numFmt = '0.0';
                }
                // Slew columns (G, H, I): 1mm display precision (full precision stored)
                if ([9, 10, 11].includes(colNumber)) {
                    cell.numFmt = '0';
                }
            });

            // Apply direction arrows to slew cells via numFmt string literals
            // numFmt format: "prefix "0" suffix" shows prefix/suffix around the number
            const getSlewFmt = (slewVal) => {
                if (slewVal === '' || slewVal === undefined || Math.abs(slewVal) < 0.5) return '0';
                const dir = slewVal < 0 ? (globalIsRH ? 'R' : 'L') : (globalIsRH ? 'L' : 'R');
                return dir === 'L' ? '"\u25C4 "0' : '0" \u25BA"';
            };

            const rawCell = excelRow.getCell(9);
            const linCell = excelRow.getCell(10);
            const corrCell = excelRow.getCell(11);
            if (typeof row.rawSlew === 'number') rawCell.numFmt = getSlewFmt(row.rawSlew);
            if (typeof row.linCorr === 'number') linCell.numFmt = '0';
            if (typeof row.corrSlew === 'number') corrCell.numFmt = getSlewFmt(row.corrSlew);
        });
        
        await workbook.xlsx.writeFile(filePath);
        return { success: true };
    } catch (e) {
        return { success: false, error: e.message };
    }
});

// IPC Handler to download template
ipcMain.handle('download-template', async (event) => {
    const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
        title: 'Download Excel Template',
        defaultPath: 'Curve_Realignment_Template.xlsx',
        filters: [{ name: 'Excel Files', extensions: ['xlsx'] }]
    });

    if (canceled || !filePath) {
        return { success: false, canceled: true };
    }
    
    try {
        const workbook = new ExcelJS.Workbook();
        const ws = workbook.addWorksheet('Template');
        ws.views = [{ showGridLines: true }];
        
        // Define columns and widths (A: Stn No, B: Existing V, C: Proposed V, D: Max Slew In, E: Max Slew Out)
        const widths = [14, 24, 24, 18, 18];
        widths.forEach((w, idx) => {
            ws.getColumn(idx + 1).width = w;
        });
        
        // 1. Title Row
        const titleRow = ws.getRow(1);
        titleRow.getCell(1).value = "TRACK CURVE REALIGNMENT SHEET (HALLADE METHOD)";
        ws.mergeCells('A1:E1');
        titleRow.height = 35;
        
        const titleCell = titleRow.getCell(1);
        titleCell.font = { name: 'Segoe UI', bold: true, size: 14, color: { argb: 'FFFFFFFF' } };
        titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A5F' } };
        titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
        
        // 2. Instructions Rows
        const instr1Row = ws.getRow(2);
        instr1Row.getCell(1).value = "Fill in Station Numbers and Existing Versines. Proposed Versine, Max Slew In, and Max Slew Out are optional.";
        ws.mergeCells('A2:E2');
        instr1Row.height = 20;
        
        const instr1Cell = instr1Row.getCell(1);
        instr1Cell.font = { name: 'Segoe UI', italic: true, size: 10, color: { argb: 'FF333333' } };
        instr1Cell.alignment = { horizontal: 'center', vertical: 'middle' };
        
        const instr2Row = ws.getRow(3);
        instr2Row.getCell(1).value = "You can include negative stations before the curve and positive stations after.";
        ws.mergeCells('A3:E3');
        instr2Row.height = 20;
        
        const instr2Cell = instr2Row.getCell(1);
        instr2Cell.font = { name: 'Segoe UI', italic: true, size: 10, color: { argb: 'FF333333' } };
        instr2Cell.alignment = { horizontal: 'center', vertical: 'middle' };
        
        const instr3Row = ws.getRow(4);
        instr3Row.getCell(1).value = "⚠️ IMPORTANT: For accurate Left (L) / Right (R) slews, use POSITIVE versines for Right-Hand curves and NEGATIVE versines for Left-Hand curves.";
        ws.mergeCells('A4:E4');
        instr3Row.height = 20;
        
        const instr3Cell = instr3Row.getCell(1);
        instr3Cell.font = { name: 'Segoe UI', bold: true, size: 10, color: { argb: 'FFD32F2F' } };
        instr3Cell.alignment = { horizontal: 'center', vertical: 'middle' };
        
        // 4. Headers Row (Row 5) - must stay above data rows (Row 6+) so it is never overwritten
        const headers = [
            "Stn No",
            "Existing Versine (mm)",
            "Proposed Versine (mm)",
            "Max Slew In (mm)",
            "Max Slew Out (mm)"
        ];
        const headerRow = ws.getRow(5);
        headerRow.values = headers;
        headerRow.height = 28;
        
        headers.forEach((h, colIdx) => {
            const cell = headerRow.getCell(colIdx + 1);
            cell.font = { name: 'Segoe UI', bold: true, size: 10, color: { argb: 'FFFFFFFF' } };
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A5F' } };
            cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
            cell.border = {
                top: { style: 'thin', color: { argb: 'FF000000' } },
                bottom: { style: 'medium', color: { argb: 'FF000000' } },
                left: { style: 'thin', color: { argb: 'FFD0D0D0' } },
                right: { style: 'thin', color: { argb: 'FFD0D0D0' } }
            };
        });
        
        // Sample data rows (starting at Row 6, right below Header Row 5)
        const templateData = [
            [-5, 0, null, null, null],
            [-4, 0, null, null, null],
            [-3, 0, null, null, null],
            [-2, 0, null, null, null],
            [-1, 0, null, null, null],
            [0, 5, null, null, null],
            [1, 10, null, null, null],
            [2, 15, null, null, null]
        ];
        
        templateData.forEach((row, idx) => {
            const rowNum = 6 + idx;
            const excelRow = ws.getRow(rowNum);
            excelRow.values = row;
            excelRow.height = 20;
            
            excelRow.eachCell({ includeEmpty: true }, (cell, colNumber) => {
                cell.font = { name: 'Segoe UI', size: 10 };
                cell.alignment = { horizontal: 'center', vertical: 'middle' };
                cell.border = {
                    top: { style: 'thin', color: { argb: 'FFD0D0D0' } },
                    bottom: { style: 'thin', color: { argb: 'FFD0D0D0' } },
                    left: { style: 'thin', color: { argb: 'FFD0D0D0' } },
                    right: { style: 'thin', color: { argb: 'FFD0D0D0' } }
                };
                // Versines (B, C): 0.1mm display precision; Max Slew limits (D, E): 1mm precision
                if (colNumber === 2 || colNumber === 3) {
                    cell.numFmt = '0.0';
                } else if (colNumber === 4 || colNumber === 5) {
                    cell.numFmt = '0';
                }
            });
        });
        
        await workbook.xlsx.writeFile(filePath);
        return { success: true, filePath };
    } catch (e) {
        return { success: false, error: e.message };
    }
});



// IPC Handler to export kinematics data as styled Excel using ExcelJS
ipcMain.handle('export-kinematics-excel', async (event, data) => {
    const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
        title: 'Export Kinematics Data',
        defaultPath: 'Kinematics_Data.xlsx',
        filters: [{ name: 'Excel Files', extensions: ['xlsx'] }]
    });
    
    if (canceled || !filePath) {
        return { success: false, canceled: true };
    }
    
    try {
        const workbook = new ExcelJS.Workbook();
        const ws = workbook.addWorksheet('Kinematics Data');
        
        ws.columns = [
            { header: 'Station', key: 'stn', width: 12 },
            { header: 'Versine (mm)', key: 'versine', width: 15 },
            { header: 'Radius (m)', key: 'radius', width: 15 },
            { header: 'Eq. Cant Vmax (mm)', key: 'eqVmax', width: 22 },
            { header: 'Eq. Cant Vslow (mm)', key: 'eqVslow', width: 23 },
            { header: 'Proposed Cant (mm)', key: 'proposedCant', width: 23 },
            { header: 'Cant Def. (mm)', key: 'cantDef', width: 18 },
            { header: 'Cant Exc. (mm)', key: 'cantExc', width: 18 },
            { header: 'Cant Gradient', key: 'cantGrad', width: 18 },
            { header: 'RCa (mm/s)', key: 'rca', width: 15 },
            { header: 'RCd (mm/s)', key: 'rcd', width: 15 },
            { header: 'Safe Speed (Kmph)', key: 'safeSpeed', width: 22 },
            { header: 'Status', key: 'status', width: 18 }
        ];
        
        const headerRow = ws.getRow(1);
        headerRow.eachCell((cell) => {
            cell.font = { bold: true, size: 11, color: { argb: 'FFFFFFFF' } };
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A5F' } };
            cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
            cell.border = {
                top: { style: 'thin' }, bottom: { style: 'thin' },
                left: { style: 'thin' }, right: { style: 'thin' }
            };
        });
        headerRow.height = 30;
        
        data.forEach((row) => {
            const addedRow = ws.addRow(row);
            addedRow.eachCell((cell) => {
                cell.alignment = { horizontal: 'center', vertical: 'middle' };
                cell.border = {
                    top: { style: 'thin', color: { argb: 'FFD4D4D4' } },
                    bottom: { style: 'thin', color: { argb: 'FFD4D4D4' } },
                    left: { style: 'thin', color: { argb: 'FFD4D4D4' } },
                    right: { style: 'thin', color: { argb: 'FFD4D4D4' } }
                };
            });
            
            // Color status column
            const statusCell = addedRow.getCell('status');
            if (row.status === 'OK') {
                statusCell.font = { color: { argb: 'FF15803D' }, bold: true };
            } else if (row.status === 'Speed Restricted') {
                statusCell.font = { color: { argb: 'FFB45309' }, bold: true };
            } else {
                statusCell.font = { color: { argb: 'FFB91C1C' }, bold: true };
            }
        });
        
        await workbook.xlsx.writeFile(filePath);
        return { success: true };
    } catch (e) {
        console.error("Export Kinematics error:", e);
        return { success: false, error: e.message };
    }
});
