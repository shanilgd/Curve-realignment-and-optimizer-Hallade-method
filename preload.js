const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
    runOptimization: (data) => ipcRenderer.invoke('run-optimization', data),
    openFileDialog: () => ipcRenderer.invoke('open-file-dialog'),
    saveFileDialog: (defaultName) => ipcRenderer.invoke('save-file-dialog', defaultName),
    readExcelData: (filePath) => ipcRenderer.invoke('read-excel-data', filePath),
    writeExcelData: (filePath, data, curveDirMode, curveNum) => ipcRenderer.invoke('write-excel-data', filePath, data, curveDirMode, curveNum),
    downloadTemplate: () => ipcRenderer.invoke('download-template'),
    saveProject: (projectJson, defaultPath) => ipcRenderer.invoke('save-project', projectJson, defaultPath),
    openProject: () => ipcRenderer.invoke('open-project'),
    checkForUpdates: () => ipcRenderer.invoke('check-for-updates'),
    downloadUpdate: () => ipcRenderer.invoke('download-update'),
    installUpdate: () => ipcRenderer.invoke('install-update'),
    getVersion: () => ipcRenderer.invoke('get-version'),
    windowMinimize: () => ipcRenderer.send('window-minimize'),
    windowMaximize: () => ipcRenderer.send('window-maximize'),
    windowClose: () => ipcRenderer.send('window-close'),
    onUpdateAvailable: (callback) => ipcRenderer.on('update-available', (_event, version) => callback(version)),
    onUpdateProgress: (callback) => ipcRenderer.on('update-progress', (_event, percent) => callback(percent)),
    onUpdateDownloaded: (callback) => ipcRenderer.on('update-downloaded', () => callback()),
    onUpdateNotAvailable: (callback) => ipcRenderer.on('update-not-available', () => callback()),
    onUpdateError: (callback) => ipcRenderer.on('update-error', (event, err) => callback(err)),
    exportTampingExcel: (data) => ipcRenderer.invoke('export-tamping-excel', data),
    exportKinematicsExcel: (data) => ipcRenderer.invoke('export-kinematics-excel', data)
});
