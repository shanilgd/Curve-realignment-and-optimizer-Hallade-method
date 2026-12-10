window.addEventListener('error', function(e) { window.electronAPI.logError(e.message + ' at ' + e.filename + ':' + e.lineno); });
// Global data structure
// ==========================================
// App Initialization
// ==========================================
async function initAppVersion() {
    if (window.electronAPI && window.electronAPI.getVersion) {
        try {
            const version = await window.electronAPI.getVersion();
            const tag = document.getElementById('app-version-tag');
            const credits = document.getElementById('credits-version');
            if (tag) tag.textContent = 'v' + version;
            if (credits) credits.textContent = version;
        } catch(e) {
            console.error('Failed to get app version:', e);
        }
    }
}
initAppVersion();

let curveData = [];
let tampingData = [];

// Chart instances
let chartVersines = null;
let chartSlews = null;
let chartSE = null;

// DOM Elements
const tabTable = document.getElementById('tab-table');
const tabChartVersine = document.getElementById('tab-chart-versine');
const tabChartSE = document.getElementById('tab-chart-se');
const tabChartSlew = document.getElementById('tab-chart-slew');
const tabLayout = document.getElementById('tab-layout');
const tabTamping = document.getElementById('tab-tamping');
const contentTable = document.getElementById('content-table');
const contentChartVersine = document.getElementById('content-chart-versine');
const contentChartSE = document.getElementById('content-chart-se');
const contentChartSlew = document.getElementById('content-chart-slew');
const contentLayout = document.getElementById('content-layout');

// Unified Tab Manager
function switchTab(activeBtnId, activeContentId) {
    // Hide all contents and deactivate all buttons
    document.querySelectorAll('.main-tab-btn').forEach(btn => btn.classList.remove('active'));
    document.querySelectorAll('.main-content-tab').forEach(c => {
        c.style.display = '';
        c.classList.remove('active');
    });
    
    // Activate requested tab
    const btn = document.getElementById(activeBtnId);
    const content = document.getElementById(activeContentId);
    if (btn) btn.classList.add('active');
    if (content) {
        content.style.display = '';
        content.classList.add('active');
    }
    
    // Trigger chart resizes if applicable
    if (activeContentId === 'content-chart-versine' && chartVersines) chartVersines.resize();
    if (activeContentId === 'content-chart-se' && chartSE) chartSE.resize();
    if (activeContentId === 'content-chart-slew' && chartSlews) chartSlews.resize();
    
    // Lazy render tables
    if (activeContentId === 'content-kinematics' && typeof renderKinematics === 'function') renderKinematics();
    if (activeContentId === 'content-tamping' && typeof generateTampingData === 'function') generateTampingData();
    if (activeContentId === 'content-layout' && typeof resetLayoutView === 'function') resetLayoutView();
}

if (tabTable) tabTable.addEventListener('click', () => switchTab('tab-table', 'content-table'));
if (tabChartVersine) tabChartVersine.addEventListener('click', () => switchTab('tab-chart-versine', 'content-chart-versine'));
if (tabChartSE) tabChartSE.addEventListener('click', () => switchTab('tab-chart-se', 'content-chart-se'));
if (tabChartSlew) tabChartSlew.addEventListener('click', () => switchTab('tab-chart-slew', 'content-chart-slew'));
if (tabLayout) tabLayout.addEventListener('click', () => switchTab('tab-layout', 'content-layout'));
const tTamping = document.getElementById('tab-tamping');
if (tTamping) tTamping.addEventListener('click', () => switchTab('tab-tamping', 'content-tamping'));
const tKinematics = document.getElementById('tab-kinematics');
if (tKinematics) tKinematics.addEventListener('click', () => switchTab('tab-kinematics', 'content-kinematics'));



const contentTamping = document.getElementById('content-tamping');
const tabKinematics = document.getElementById('tab-kinematics');
const contentKinematics = document.getElementById('content-kinematics');


const btnGenerate = document.getElementById('btn-generate-table');
const btnOpenProject = document.getElementById('btn-open-project');
const btnSaveProject = document.getElementById('btn-save-project');
const btnDownloadTemplate = document.getElementById('btn-download-template');
const btnImportExcelHeader = document.getElementById('btn-import-excel');
const btnExportExcel = document.getElementById('btn-export-excel');
const btnClear = document.getElementById('btn-clear');
const btnOptimize = document.getElementById('btn-optimize');
let currentProjectPath = null;

const tableFoot = document.getElementById('table-foot');
const totalExgEl = document.getElementById('total-exg');
const totalProEl = document.getElementById('total-pro');
const tableBody = document.getElementById('table-body');
const slewLimitInput = document.getElementById('slew-limit');
const optStatus = document.getElementById('optimization-status');

// Stat Elements
const statTotalStns = document.getElementById('stat-total-stns');
const statTotalVersine = document.getElementById('stat-total-versine');
const statMaxSlew = document.getElementById('stat-max-slew');
const statSmoothness = document.getElementById('stat-smoothness');

// Right Panel Tab Listeners






const tampingConstInput = document.getElementById('tamping-constant');
if (tampingConstInput) {
    tampingConstInput.addEventListener('input', () => {
        if (curveData.length > 0 && typeof generateTampingData === 'function') generateTampingData();
    });
}

const btnExportTamping = document.getElementById('btn-export-tamping');
console.log('[TAMPING] btnExportTamping element:', btnExportTamping);
if (btnExportTamping) {
    btnExportTamping.addEventListener('click', async () => {
        console.log('[TAMPING] Export button clicked');
        console.log('[TAMPING] tampingData length:', tampingData ? tampingData.length : 'undefined');
        if (!tampingData || tampingData.length === 0) {
            console.log('[TAMPING] No data, returning');
            showToast('No tamping data to export. Please generate data first.', 'error');
            return;
        }
        try {
            console.log('[TAMPING] Calling electronAPI.exportTampingExcel...');
            const result = await window.electronAPI.exportTampingExcel({ rows: tampingData, curveDirMode: document.getElementById('curve-direction') ? document.getElementById('curve-direction').value : 'AUTO' });
            console.log('[TAMPING] Result:', result);
            if (result && result.success) {
                showToast('Tamping data exported successfully!', 'success');
            } else if (result && !result.canceled && result.error) {
                showToast('Export failed: ' + result.error, 'error');
            }
        } catch (err) {
            console.error('[TAMPING] Export error:', err);
            showToast('Export error: ' + err.message, 'error');
        }
    });
} else {
    console.error('[TAMPING] btn-export-tamping element NOT FOUND');
}




// Setup Initial Blank Charts
function initCharts() {
    const ctxVer = document.getElementById('chart-versines').getContext('2d');
    chartVersines = new Chart(ctxVer, {
        type: 'line',
        data: {
            labels: [],
            datasets: [
                {
                    label: 'Existing Versine',
                    data: [],
                    borderColor: '#f87171',
                    backgroundColor: 'rgba(248, 113, 113, 0.1)',
                    borderWidth: 2,
                    tension: 0.2,       // straight lines between stations — no artificial bumps/dips from spline interpolation
                    pointRadius: 0,
                    pointHoverRadius: 6,
                    fill: false
                },
                {
                    label: 'Proposed Versine',
                    data: [],
                    borderColor: '#60a5fa',
                    backgroundColor: 'rgba(96, 165, 250, 0.1)',
                    borderWidth: 3,
                    tension: 0.2,       // straight lines between stations — no artificial bumps/dips from spline interpolation
                    pointRadius: 0,
                    pointHoverRadius: 6,
                    fill: false
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                y: {
                    grid: { color: 'rgba(255, 255, 255, 0.05)' },
                    ticks: { color: '#94a3b8' }
                },
                x: {
                    grid: { color: 'rgba(255, 255, 255, 0.05)' },
                    ticks: { color: '#94a3b8' }
                }
            },
            plugins: {
                legend: { labels: { color: '#f8fafc' } }
            }
        }
    });

    const ctxSlew = document.getElementById('chart-slews').getContext('2d');
    chartSlews = new Chart(ctxSlew, {
        type: 'line',
        data: {
            labels: [],
            datasets: [
                {
                    label: 'Corrected Slew',
                    data: [],
                    borderColor: '#3b82f6',
                    backgroundColor: 'rgba(59, 130, 246, 0.1)',
                    borderWidth: 3,
                    tension: 0.3,       // straight lines between stations — no spline overshoot
                    pointRadius: 0,
                    pointHoverRadius: 6,
                    fill: true
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                y: {
                    grid: { color: 'rgba(255, 255, 255, 0.05)' },
                    ticks: { color: '#94a3b8' }
                },
                x: {
                    grid: { color: 'rgba(255, 255, 255, 0.05)' },
                    ticks: { color: '#94a3b8' }
                }
            },
            plugins: {
                legend: { labels: { color: '#f8fafc' } }
            }
        }
    });

    const ctxSE = document.getElementById('chart-se');
    if (ctxSE) {
        chartSE = new Chart(ctxSE.getContext('2d'), {
            type: 'line',
            data: {
                labels: [],
                datasets: [{
                    label: 'Proposed Cant (SE)',
                    data: [],
                    borderColor: '#f59e0b',
                    backgroundColor: 'rgba(245, 158, 11, 0.1)',
                    borderWidth: 2,
                    tension: 0.1,
                    pointRadius: 2,
                    pointHoverRadius: 6,
                    fill: true
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                scales: {
                    y: {
                        grid: { color: 'rgba(255, 255, 255, 0.05)' },
                        ticks: { color: '#94a3b8' }
                    },
                    x: {
                        grid: { color: 'rgba(255, 255, 255, 0.05)' },
                        ticks: { color: '#94a3b8' }
                    }
                },
                plugins: {
                    legend: { labels: { color: '#f8fafc' } }
                }
            }
        });
    }
}

// Generate Station Table Grid dynamically
btnGenerate.addEventListener('click', () => {
    const beforeVal = document.getElementById('stns-before').value.trim();
    const beforeCount = beforeVal !== "" ? (parseInt(beforeVal) || 0) : 5;
    
    const curveVal = document.getElementById('stns-curve').value.trim();
    const curveCount = curveVal !== "" ? (parseInt(curveVal) || 0) : 31;
    
    const afterVal = document.getElementById('stns-after').value.trim();
    const afterCount = afterVal !== "" ? (parseInt(afterVal) || 0) : 5;
    
    curveData = [];
    
    // Stations before curve (Negative stations)
    for (let i = beforeCount; i >= 1; i--) {
        curveData.push({ stn: `-${i}`, exg: 0, pro: 0 });
    }
    
    // Stations in curve (0 to n)
    for (let i = 0; i < curveCount; i++) {
        curveData.push({ stn: `${i}`, exg: 0, pro: 0 });
    }
    
    // Stations after curve (Positive stations)
    for (let i = 1; i <= afterCount; i++) {
        curveData.push({ stn: `+${i}`, exg: 0, pro: 0 });
    }
    
    recalculate();
    renderTable();
    updateCharts();
    
    btnOptimize.disabled = false;
    btnExportExcel.disabled = false;
});

// Excel Import
async function handleExcelImport() {
    const path = await window.electronAPI.openFileDialog();
    if (!path) return;
    
    const result = await window.electronAPI.readExcelData(path);
    if (result.success) {
        curveData = result.data.map(row => ({
            stn: row.stn,
            exg: row.exg,
            pro: row.pro,
            maxIn: row.maxIn,
            maxOut: row.maxOut,
            locked: row.locked
        }));
        currentProjectPath = null;
        
        recalculate();
        renderTable();
        if (typeof renderKinematics === 'function') renderKinematics();
        updateCharts();
        
        btnOptimize.disabled = false;
        btnExportExcel.disabled = false;
        
        showToast("Excel data imported successfully!", "success");
    } else {
        showToast(`Import failed: ${result.error}`, "error");
    }
}

btnImportExcelHeader.addEventListener('click', handleExcelImport);

// Template Download
btnDownloadTemplate.addEventListener('click', async () => {
    const result = await window.electronAPI.downloadTemplate();
    if (result && result.success) {
        showToast("Template downloaded successfully!", "success");
    } else if (result && result.error) {
        showToast(`Template download failed: ${result.error}`, "error");
    }
});

// Excel Export
btnExportExcel.addEventListener('click', async () => {
    if (curveData.length === 0) return;
    const path = await window.electronAPI.saveFileDialog('Curve_Realignment_Output.xlsx');
    if (!path) return;
    
    const dirMode = document.getElementById('curve-direction').value;
    const curveNum = document.getElementById('curve-no').value;
    const result = await window.electronAPI.writeExcelData(path, curveData, dirMode, curveNum);
    if (result.success) {
        showStatus("Excel output saved successfully!", "success");
    } else {
        showStatus(`Export failed: ${result.error}`, "error");
    }
});

// Run SciPy Optimizer
btnOptimize.addEventListener('click', async () => {
    if (curveData.length === 0) return;
    
    showStatus("Running SciPy optimization in the background...", "warning");
    btnOptimize.disabled = true;
    
    const stns = curveData.map(r => r.stn);
    const v_ex = curveData.map(r => r.exg);
    
    let slewLimit = null;
    const limitVal = slewLimitInput.value ? slewLimitInput.value.trim() : "";
    if (limitVal !== "") {
        slewLimit = parseFloat(limitVal);
    }
    
    const max_slew_in = curveData.map(r => (r.maxIn === '' || r.maxIn === undefined || r.maxIn === null) ? null : parseFloat(r.maxIn));
    const max_slew_out = curveData.map(r => (r.maxOut === '' || r.maxOut === undefined || r.maxOut === null) ? null : parseFloat(r.maxOut));
    const locked_versines = curveData.map(r => r.locked ? r.pro : null);
    
    // Auto-lock boundary zero stations to 0 to ensure perfect merging to straight track
    for (let i = 0; i < curveData.length; i++) {
        if (Math.abs(curveData[i].exg) <= 3.0) {
            if (locked_versines[i] === null) locked_versines[i] = 0;
        } else {
            break;
        }
    }
    for (let i = curveData.length - 1; i >= 0; i--) {
        if (Math.abs(curveData[i].exg) <= 3.0) {
            if (locked_versines[i] === null) locked_versines[i] = 0;
        } else {
            break;
        }
    }
    const optModeEl = document.getElementById('opt-mode');
    const optMode = optModeEl ? optModeEl.value : 'l2';
    const maxGradInput = document.getElementById("max-gradient-input");
    const maxGradient = (maxGradInput && maxGradInput.value) ? parseFloat(maxGradInput.value) : null;
    
    let payload = { 
        stns, v_ex, max_slew_in, max_slew_out, 
        slew_limit: slewLimit, 
        locked_versines: locked_versines,
        max_gradient: maxGradient,
        mode: optMode
    };

    if (optMode === 'hard') {
        let circ_ranges = [];
        const numCompoundsEl = document.getElementById('num-compounds');
        const numCompounds = numCompoundsEl ? parseInt(numCompoundsEl.value) : 1;
        for (let i = 0; i < numCompounds; i++) {
            const hStart = document.getElementById(`hard-start-input-${i}`);
            const hEnd = document.getElementById(`hard-end-input-${i}`);
            if (hStart && hEnd && hStart.value.trim() !== '' && hEnd.value.trim() !== '') {
                const sIdx = curveData.findIndex(r => r.stn == hStart.value.trim());
                const eIdx = curveData.findIndex(r => r.stn == hEnd.value.trim());
                if (sIdx !== -1 && eIdx !== -1 && sIdx < eIdx) {
                    circ_ranges.push([sIdx, eIdx]);
                }
            }
        }
        payload.circ_ranges = circ_ranges;
    }

    const response = await window.electronAPI.runOptimization(payload);
    btnOptimize.disabled = false;
    
    if (response.success) {
        // Populate optimized proposed versines back to curveData
        curveData.forEach((row, idx) => {
            row.pro = response.v_pro[idx];
        });
        
        recalculate();
        renderTable();
        if (typeof renderKinematics === 'function') renderKinematics();
        updateCharts();
        
        const slews = curveData.map(r => r.corrSlew);
        const maxSlewStr = Math.round(Math.max(...slews.map(Math.abs)));
        
        const maxSlewEl = document.getElementById('stat-max-slew');
        if (maxSlewEl) {
            maxSlewEl.textContent = maxSlewStr + " mm";
        }
        document.getElementById('stat-total-versine').textContent = curveData.reduce((s, r) => s + r.exg, 0) + " mm";
        
          

        document.getElementById('stat-total-stns').textContent = curveData.length;

        let msg = `Optimization successful! Max Slew: ${maxSlewStr} mm.`;
        if (response.warning) {
            msg += ` Note: ${response.warning}`;
            showStatus(msg, "warning");
        } else {
            showStatus(msg, "success");
        }
    } else {
        showStatus(`Optimization failed: ${response.error}`, "error");
    }
});

function clearWorkspaceDisplay(preserveCantOverrides = false) {
    tableBody.innerHTML = `<tr><td colspan="11" class="empty-state">No stations generated. Click "Import Excel" or "Generate Station Grid" to begin.</td></tr>`;
    btnOptimize.disabled = true;
    btnExportExcel.disabled = true;
    
    if (statTotalStns) statTotalStns.textContent = "-";
    if (statTotalVersine) statTotalVersine.textContent = "-";
    if (statMaxSlew) statMaxSlew.textContent = "-";
    if (statSmoothness) statSmoothness.textContent = "-";
    
    if (chartVersines) {
        chartVersines.data.labels = [];
        chartVersines.data.datasets[0].data = [];
        chartVersines.data.datasets[1].data = [];
        chartVersines.update();
    }
    if (chartSlews) {
        chartSlews.data.labels = [];
        chartSlews.data.datasets[0].data = [];
        chartSlews.update();
    }
    if (chartSE) {
        chartSE.data.labels = [];
        chartSE.data.datasets[0].data = [];
        chartSE.update();
    }
    
    optStatus.classList.add('hidden');
    if (tableFoot) tableFoot.classList.add('hidden');
    
    // Clear Curve layout
    layoutData = { existing: [], proposed: [] };
    drawLayout();
    
    // Clear Kinematics
    if (!preserveCantOverrides) window.kCantOverrides = {};
    if (typeof renderKinematics === 'function') renderKinematics();
    
    // Clear Tamping machine data
    tampingData = [];
    if (typeof renderTampingTable === 'function') renderTampingTable();
    const tampingBody = document.querySelector('#tamping-table tbody');
    if (tampingBody) tampingBody.innerHTML = '<tr><td colspan="6" class="empty-state">No data available.</td></tr>';
}

// Clear Data
btnClear.addEventListener('click', () => {
    curveData = [];
    currentProjectPath = null;
    undoStack = [];
    redoStack = [];
    if (typeof updateUndoRedoUI === 'function') updateUndoRedoUI();
    clearWorkspaceDisplay(false);
    const resetCantBtn = document.getElementById('btn-reset-cant-overrides');
    if (resetCantBtn) resetCantBtn.style.display = 'none';
});

// Slew Math Recalculation (Exactly matches Excel)
function getSlewDirection(slew, exg) {
    if (Math.abs(slew) < 0.05) return "";
    const dirMode = document.getElementById('curve-direction') ? document.getElementById('curve-direction').value : 'AUTO';
    
    let isRH = true;
    if (dirMode === 'LH') {
        isRH = false;
    } else if (dirMode === 'AUTO') {
        // Evaluate overall curve direction to prevent local negative versines from flipping arrows
        const sumExg = typeof curveData !== 'undefined' ? curveData.reduce((s, r) => s + (r.exg || 0), 0) : 0;
        isRH = sumExg >= 0;
    }
    
    return slew < 0 ? (isRH ? "R" : "L") : (isRH ? "L" : "R");
}


function checkIsRH(exg) {
    const dirMode = document.getElementById('curve-direction') ? document.getElementById('curve-direction').value : 'AUTO';
    // LH Mode: +ve versine means LH, -ve means RH
    if (dirMode === 'LH') return (parseFloat(exg) < 0);
    // RH / AUTO Mode: +ve versine means RH, -ve means LH
    return (parseFloat(exg) >= 0);
}

function formatVal(val) {
    if (val === undefined || val === null || isNaN(val)) return "";
    return Number(val).toFixed(1);
}

function recalculate() {
    const N = curveData.length;
    if (N === 0) return;
    
    // First Pass: Diff, cumulative sums, raw slew
    let prevFirstSum = 0;
    let prevSecondSum = 0;
    
    curveData.forEach((row) => {
        row.diff = row.pro - row.exg;
        row.firstSum = prevFirstSum + row.diff;
        row.secondSum = prevSecondSum + prevFirstSum;
        row.rawSlew = -2 * row.secondSum;
        
        prevFirstSum = row.firstSum;
        prevSecondSum = row.secondSum;
    });
    
    // Second Pass: Linear correction and corrected slew
    const lastRawSlew = curveData[N-1].rawSlew;
    
    curveData.forEach((row, idx) => {
        row.linCorr = lastRawSlew * idx / (N - 1);
        row.corrSlew = row.rawSlew - row.linCorr;
        
        // NOTE: corrSlew = -2 * secondSum is already sign-consistent for both RH and LH curves.
        // Positive corrSlew = Outward slew, Negative corrSlew = Inward slew.
        // The arrow direction (L/R) is resolved by checkIsRH() during rendering.
        // No sign flip needed here.
    });
    
    // Update Stats
    if (totalExgEl) {
        const sumExg = curveData.reduce((s, r) => s + r.exg, 0);
        totalExgEl.textContent = formatVal(sumExg);
    }
    if (totalProEl) {
        const sumPro = curveData.reduce((s, r) => s + r.pro, 0);
        totalProEl.textContent = formatVal(sumPro);
    }
    
    // Update Final Stats in Sticky Footer
    const finalFirstSumEl = document.getElementById('final-first-sum');
    const finalSecondSumEl = document.getElementById('final-second-sum');
    const finalRawSlewEl = document.getElementById('final-raw-slew');
    const finalLinearCorrEl = document.getElementById('final-linear-corr');
    const finalCorrSlewEl = document.getElementById('final-corr-slew');
    
    if (curveData.length > 0) {
        const lastRow = curveData[curveData.length - 1];
        if (finalFirstSumEl) finalFirstSumEl.textContent = formatVal(lastRow.firstSum);
        if (finalSecondSumEl) finalSecondSumEl.textContent = formatVal(lastRow.secondSum);
        
        let rawSlewText = lastRow.rawSlew.toFixed(0);
        if (parseFloat(rawSlewText) > 0) rawSlewText = "+" + rawSlewText;
        if (rawSlewText === "-0") rawSlewText = "0";
        
        const corrSlewDir = getSlewDirection(lastRow.corrSlew, lastRow.exg);
        const corrSlewText = Math.abs(lastRow.corrSlew).toFixed(0) + (corrSlewDir ? ` (${corrSlewDir})` : "");

        if (finalRawSlewEl) finalRawSlewEl.textContent = rawSlewText;
        if (finalLinearCorrEl) finalLinearCorrEl.textContent = lastRow.linCorr.toFixed(0);
        if (finalCorrSlewEl) finalCorrSlewEl.textContent = corrSlewText;
    } else {
        if (finalFirstSumEl) finalFirstSumEl.textContent = '0';
        if (finalSecondSumEl) finalSecondSumEl.textContent = '0';
        if (finalRawSlewEl) finalRawSlewEl.textContent = '0';
        if (finalLinearCorrEl) finalLinearCorrEl.textContent = '0';
        if (finalCorrSlewEl) finalCorrSlewEl.textContent = '0';
    }
    
    const maxS = Math.max(...curveData.map(r => Math.abs(r.corrSlew)));
    const maxSlewEl = document.getElementById('stat-max-slew');
    if (maxSlewEl) {
        maxSlewEl.textContent = Math.round(maxS) + " mm";
    }
    
    const totalVersineEl = document.getElementById('stat-total-versine');
    if (totalVersineEl) totalVersineEl.textContent = formatVal(curveData.reduce((s, r) => s + r.exg, 0)) + " mm";
    
    const totalStnsEl2 = document.getElementById('stat-total-stns');
    if (totalStnsEl2) totalStnsEl2.textContent = N;
    
    // Update layout data if helper is defined
    if (typeof calculateLayoutData === 'function') {
        layoutData = calculateLayoutData();
    if (typeof syncCurveFlipped === 'function') syncCurveFlipped();
        const contentLayout = document.getElementById('content-layout');


const contentTamping = document.getElementById('content-tamping');
const tabKinematics = document.getElementById('tab-kinematics');
const contentKinematics = document.getElementById('content-kinematics');

        if (contentLayout && contentLayout.classList.contains('active')) {
            drawLayout();
        }
    }
    
    // Total Track Shift (Sum of absolute slews) - represents total work/effort
    const totalShift = curveData.reduce((sum, r) => sum + Math.abs(r.corrSlew || 0), 0);
    const smoothnessEl = document.getElementById('stat-smoothness');
    if (smoothnessEl) {
        smoothnessEl.innerHTML = formatVal(totalShift) + ' <span style="font-size:0.7em">mm</span>';
        smoothnessEl.title = "Total absolute slew required";
    }
}

// Render Table rows
function renderTable() {
    if (curveData.length === 0) return;
    
    tableBody.innerHTML = '';
    if (tableFoot) tableFoot.classList.remove('hidden');
    
    curveData.forEach((row, idx) => {
        const tr = document.createElement('tr');
        
        // Color class for corrected slew
        
        
        let rawSlewText = row.rawSlew.toFixed(0);
        if (parseFloat(rawSlewText) > 0) rawSlewText = "+" + rawSlewText;
        if (rawSlewText === "-0") rawSlewText = "0";
        const corrSlewDir = getSlewDirection(row.corrSlew, row.exg);
        const corrSlewText = Math.abs(row.corrSlew).toFixed(0) + (corrSlewDir ? ` (${corrSlewDir})` : "");
          let slewClass = 'slew-zero';
          if (corrSlewDir === 'R') slewClass = 'slew-positive';
          else if (corrSlewDir === 'L') slewClass = 'slew-negative';
        
        tr.innerHTML = `
            <td>${row.stn}</td>
            <td><input type="number" step="any" class="cell-input cell-exg" data-idx="${idx}" value="${row.exg !== undefined && row.exg !== null ? formatVal(row.exg) : ''}" placeholder="0"></td>
            <td>
                  <div class="input-wrapper">
                      <input type="number" step="any" class="cell-input cell-pro proposed-input ${row.locked ? 'is-locked' : ''}" data-idx="${idx}" value="${row.pro !== undefined && row.pro !== null ? formatVal(row.pro) : ''}" placeholder="0">
                      <button class="lock-btn ${row.locked ? 'is-locked' : ''}" data-idx="${idx}" title="Toggle lock">
                          <i class="fa-solid ${row.locked ? 'fa-lock' : 'fa-lock-open'}"></i>
                      </button>
                  </div>
              </td>
            <td><input type="number" step="any" class="cell-input cell-max-in" data-idx="${idx}" placeholder="-" value="${row.maxIn !== undefined ? row.maxIn : ''}"></td>
            <td><input type="number" step="any" class="cell-input cell-max-out" data-idx="${idx}" placeholder="-" value="${row.maxOut !== undefined ? row.maxOut : ''}"></td>
            <td class="text-center hover-cell" data-idx="${idx}" data-col="D">${formatVal(row.diff)}</td>
            <td class="text-center hover-cell" data-idx="${idx}" data-col="E">${formatVal(row.firstSum)}</td>
            <td class="text-center hover-cell" data-idx="${idx}" data-col="F">${formatVal(row.secondSum)}</td>
            <td class="text-center hover-cell" data-idx="${idx}" data-col="G">${rawSlewText}</td>
            <td class="text-center hover-cell" data-idx="${idx}" data-col="H">${row.linCorr.toFixed(0)}</td>
            <td class="text-center hover-cell ${slewClass}" data-idx="${idx}" data-col="I">${corrSlewText}</td>
        `;
        
        tableBody.appendChild(tr);
    });
    
    // Attach event listeners to inputs to allow direct manual entry editing
    document.querySelectorAll('.cell-exg').forEach(input => {
        input.addEventListener('change', (e) => {
            const idx = parseInt(e.target.dataset.idx);
            saveState();
            curveData[idx].exg = parseFloat(e.target.value) || 0;
            recalculate();
            updateRowValues(idx);
            updateCharts();
        });
    });
    
    document.querySelectorAll('.cell-pro').forEach(input => {
        input.addEventListener('change', (e) => {
            const idx = parseInt(e.target.dataset.idx);
            saveState();
            curveData[idx].pro = parseFloat(e.target.value) || 0;
            recalculate();
            updateRowValues(idx);
            updateCharts();
        });
    });
    
    document.querySelectorAll('.cell-max-in').forEach(input => {
        input.addEventListener('change', (e) => {
            const idx = parseInt(e.target.dataset.idx);
            curveData[idx].maxIn = e.target.value;
        });
    });
    
    document.querySelectorAll('.cell-max-out').forEach(input => {
        input.addEventListener('change', (e) => {
            const idx = parseInt(e.target.dataset.idx);
            curveData[idx].maxOut = e.target.value;
        });
    });
    
    document.querySelectorAll('.lock-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const idx = parseInt(e.currentTarget.dataset.idx);
            curveData[idx].locked = !curveData[idx].locked;
            renderTable();
        });
    });

    // ── Excel-style arrow key navigation ──────────────────────────────────────
    // Editable columns in left-to-right order (matches DOM column order)
    const EDITABLE_COLS = ['cell-exg', 'cell-pro', 'cell-max-in', 'cell-max-out'];

    document.querySelectorAll('.cell-input').forEach(input => {
        input.addEventListener('keydown', (e) => {
            const key = e.key;
            if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter', 'Tab'].includes(key)) return;

            // Determine current position
            const idx = parseInt(input.dataset.idx);           // row index
            const colClass = EDITABLE_COLS.find(c => input.classList.contains(c));
            if (!colClass) return;
            const colIdx = EDITABLE_COLS.indexOf(colClass);    // column index

            let targetRow = idx;
            let targetCol = colIdx;

            if (key === 'ArrowUp') {
                e.preventDefault();
                targetRow = idx - 1;
            } else if (key === 'ArrowDown' || key === 'Enter') {
                e.preventDefault();
                targetRow = idx + 1;
            } else if (key === 'ArrowLeft') {
                e.preventDefault();
                targetCol = colIdx - 1;
                if (targetCol < 0) { targetCol = EDITABLE_COLS.length - 1; targetRow = idx - 1; }
            } else if (key === 'ArrowRight') {
                e.preventDefault();
                targetCol = colIdx + 1;
                if (targetCol >= EDITABLE_COLS.length) { targetCol = 0; targetRow = idx + 1; }
            } else if (key === 'Tab') {
                e.preventDefault();
                if (e.shiftKey) {
                    targetCol = colIdx - 1;
                    if (targetCol < 0) { targetCol = EDITABLE_COLS.length - 1; targetRow = idx - 1; }
                } else {
                    targetCol = colIdx + 1;
                    if (targetCol >= EDITABLE_COLS.length) { targetCol = 0; targetRow = idx + 1; }
                }
            }

            // Clamp to valid rows
            if (targetRow < 0 || targetRow >= curveData.length) return;

            const targetInput = tableBody.querySelector(
                `input.${EDITABLE_COLS[targetCol]}[data-idx="${targetRow}"]`
            );
            if (targetInput) {
                targetInput.focus();
                targetInput.select();
                // Scroll the cell into view smoothly if outside the visible area
                targetInput.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
            }
        });
    });
    // ──────────────────────────────────────────────────────────────────────────
}

// Inline updates of row values without re-rendering the entire table (keeps input focus)
function updateRowValues(idx) {
    recalculate();
    
    // We must update ALL rows because changing a value at idx affects the mathematical sums for every row after it
    const rows = tableBody.querySelectorAll('tr');
    curveData.forEach((row, i) => {
        const tr = rows[i];
        if (!tr) return;
        
        
        
        let rawSlewText = row.rawSlew.toFixed(0);
        if (parseFloat(rawSlewText) > 0) rawSlewText = "+" + rawSlewText;
        if (rawSlewText === "-0") rawSlewText = "0";
        const corrSlewDir = getSlewDirection(row.corrSlew, row.exg);
        const corrSlewText = Math.abs(row.corrSlew).toFixed(0) + (corrSlewDir ? ` (${corrSlewDir})` : "");
          let slewClass = 'slew-zero';
          if (corrSlewDir === 'R') slewClass = 'slew-positive';
          else if (corrSlewDir === 'L') slewClass = 'slew-negative';
        
        tr.children[5].textContent = formatVal(row.diff);
        tr.children[6].textContent = formatVal(row.firstSum);
        tr.children[7].textContent = formatVal(row.secondSum);
        tr.children[8].textContent = rawSlewText;
        tr.children[9].textContent = row.linCorr.toFixed(0);
        tr.children[10].className = `text-center hover-cell ${slewClass}`;
        tr.children[10].textContent = corrSlewText;
    });
}

// Update charts with current dataset
function updateCharts() {
    if (curveData.length === 0) return;
    
    const labels = curveData.map(r => r.stn);
    const existing = curveData.map(r => r.exg);
    const proposed = curveData.map(r => r.pro);
    const slews = curveData.map(r => r.corrSlew);
    
    if (chartVersines) {
        chartVersines.data.labels = labels;
        chartVersines.data.datasets[0].data = existing;
        chartVersines.data.datasets[1].data = proposed;
        chartVersines.update();
    }
    
    if (chartSlews) {
        chartSlews.data.labels = labels;
        chartSlews.data.datasets[0].data = slews;
        chartSlews.update();
    }
    
    if (chartSE) {
        // Find kinematics data
        const kTable = document.getElementById('kinematics-table');
        const kRows = kTable ? kTable.querySelectorAll('tbody tr') : [];
        let seData = [];
        
        if (kRows.length > 0 && !kRows[0].classList.contains('empty-state')) {
            seData = Array.from(kRows).map(r => {
                const span = r.querySelector('.k-cant-val');
                return span ? parseFloat(span.textContent) || 0 : 0;
            });
        }
        
        chartSE.data.labels = labels;
        chartSE.data.datasets[0].data = seData;
        chartSE.update();
    }
}

// Show Status banner
function showToast(message, type = 'success') {
    const toast = document.getElementById('global-toast');
    if (!toast) return;
    toast.textContent = message;
    
    toast.className = `global-toast toast-${type} show`;
    
    setTimeout(() => {
        toast.classList.remove('show');
    }, 4000);
}

function showStatus(msg, type) {

    optStatus.textContent = msg;
    optStatus.className = `status-msg ${type}`;
}

// Start Up
window.addEventListener('DOMContentLoaded', () => {
    initCharts();
});




// Kinematics table tooltip — reuses #custom-tooltip for consistent styling
let kTipTimeout;
document.addEventListener('mouseover', function(e) {
    const td = e.target.closest('.k-tip');
    if (!td) return;
    clearTimeout(kTipTimeout);
    kTipTimeout = setTimeout(function() {
        const tip = document.getElementById('custom-tooltip');
        if (!tip) return;
        const title   = td.getAttribute('data-ktitle')  || '';
        const formula = td.getAttribute('data-kformula')|| '';
        const calc    = td.getAttribute('data-kcalc')   || '';
        const result  = td.getAttribute('data-kresult') || '';
        tip.innerHTML = `
            <h4>${title}</h4>
            <div class="formula">${formula}</div>
            <div class="calculation">${calc}</div>
            <div class="result">Result: ${result}</div>
        `;
        const rect = td.getBoundingClientRect();
        let left = rect.left + window.scrollX + (rect.width / 2) - 175;
        let top  = rect.top  + window.scrollY - 130;
        if (left < 10) left = 10;
        if (top  < 10) top  = rect.bottom + window.scrollY + 10;
        tip.style.left = left + 'px';
        tip.style.top  = top  + 'px';
        tip.classList.add('visible');
    }, 700);
});
document.addEventListener('mouseout', function(e) {
    const td = e.target.closest('.k-tip');
    if (!td) return;
    clearTimeout(kTipTimeout);
    const tip = document.getElementById('custom-tooltip');
    if (tip) tip.classList.remove('visible');
});

// Custom Tooltip Logic
const tooltip = document.getElementById('custom-tooltip');
let tooltipTimeout;

tableBody.addEventListener('mouseover', (e) => {
    const td = e.target.closest('.hover-cell');
    if (!td) return;
    
    const idx = parseInt(td.getAttribute('data-idx'));
    const col = td.getAttribute('data-col');
    if (isNaN(idx) || !curveData[idx]) return;
    
    const row = curveData[idx];
    const N = curveData.length;
    
    tooltipTimeout = setTimeout(() => {
        let title = '';
        let formula = '';
        let calc = '';
        let result = '';
        
        if (col === 'D') {
            title = 'Difference (D)';
            formula = 'D = Proposed (C) - Existing (B)';
            calc = `D = ${row.pro.toFixed(2)} - ${row.exg.toFixed(2)}`;
            result = row.diff.toFixed(2);
        } else if (col === 'E') {
            title = 'First Sum (E)';
            formula = 'E = Prev First Sum + Diff (D)';
            const prevE = idx === 0 ? 0 : curveData[idx-1].firstSum;
            calc = `E = ${prevE.toFixed(2)} + ${row.diff.toFixed(2)}`;
            result = row.firstSum.toFixed(2);
        } else if (col === 'F') {
            title = 'Second Sum (F)';
            formula = 'F = Prev Second Sum + Prev First Sum (E)';
            const prevF = idx === 0 ? 0 : curveData[idx-1].secondSum;
            const prevE = idx === 0 ? 0 : curveData[idx-1].firstSum;
            calc = `F = ${prevF.toFixed(2)} + ${prevE.toFixed(2)}`;
            result = row.secondSum.toFixed(2);
        } else if (col === 'G') {
        title = 'Raw Slew (G)';
        formula = 'G = -2 &times; Second Sum (F)';
        calc = `G = -2 &times; ${row.secondSum.toFixed(2)}`;
        let rawSlewText = row.rawSlew.toFixed(0);
        if (parseFloat(rawSlewText) > 0) rawSlewText = "+" + rawSlewText;
        if (rawSlewText === "-0") rawSlewText = "0";
        result = rawSlewText;
        } else if (col === 'H') {
        title = 'Linear Correction (H)';
        formula = 'H = Final Raw Slew &times; (Current Index / Total Intervals)';
        const finalRaw = curveData[N-1].rawSlew;
        calc = `H = ${finalRaw.toFixed(0)} &times; (${idx} / ${N-1})`;
            result = row.linCorr.toFixed(0) + ' mm';
        } else if (col === 'I') {
            title = 'Corrected Slew (I)';
            formula = 'I = Raw Slew (G) - Linear Correction (H)';
            calc = `I = ${row.rawSlew.toFixed(0)} - ${row.linCorr.toFixed(0)}`;
            const corrSlewDir = getSlewDirection(row.corrSlew, row.exg);
            result = Math.abs(row.corrSlew).toFixed(0) + (corrSlewDir ? ` (${corrSlewDir})` : "") + ' mm';
        }
        
        tooltip.innerHTML = `
            <h4>${title}</h4>
            <div class="formula">${formula}</div>
            <div class="calculation">${calc}</div>
            <div class="result">Result: ${result}</div>
        `;
        
        const rect = td.getBoundingClientRect();
        let left = rect.left + window.scrollX + (rect.width / 2) - 175;
        let top = rect.top + window.scrollY - 120;
        
        if (left < 10) left = 10;
        if (top < 10) top = rect.bottom + window.scrollY + 10;
        
        tooltip.style.left = `${left}px`;
        tooltip.style.top = `${top}px`;
        tooltip.classList.add('visible');
    }, 1000);
});

tableBody.addEventListener('mouseout', (e) => {
    const td = e.target.closest('.hover-cell');
    if (td) {
        clearTimeout(tooltipTimeout);
        tooltip.classList.remove('visible');
    }
});

// Custom Slew Tooltip Logic
const slewTooltip = document.getElementById('slew-tooltip');
if (statMaxSlew && slewTooltip) {
    statMaxSlew.addEventListener('click', () => {
        if (!curveData || curveData.length === 0) return;
        
        // Find maximum absolute slew
        const slews = curveData.map(r => Math.abs(r.corrSlew || 0));
        if (slews.length === 0) return;
        const maxS = Math.max(...slews);
        const roundedMax = Math.round(maxS);
        
        if (roundedMax === 0) return;
        
        // Find stations matching the max absolute slew (rounded)
        const matchingStations = curveData.filter(r => Math.round(Math.abs(r.corrSlew || 0)) === roundedMax);
        if (matchingStations.length === 0) return;
        
        // Generate station list HTML
        let stationListHtml = '';
        matchingStations.forEach(stn => {
            const val = stn.corrSlew || 0;
            const sign = val >= 0 ? '+' : '';
            const valClass = val >= 0 ? 'positive' : 'negative';
            const slewDir = getSlewDirection(val, stn.exg);
            stationListHtml += `
                <div class="station-item">
                    <span class="station-badge">Stn ${stn.stn}</span>
                    <span class="station-val ${valClass}">${sign}${val.toFixed(1)} mm${slewDir ? ` (${slewDir})` : ""}</span>
                </div>
            `;
        });
        
        slewTooltip.innerHTML = `
            <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 6px;">
                <h4 style="margin: 0; padding-bottom: 0; border: none;"><i class="fa-solid fa-location-dot"></i> Max Slew Stations</h4>
                <i class="fa-solid fa-xmark close-slew-btn" style="cursor: pointer; color: #94a3b8; font-size: 1.1rem; padding: 0 4px;"></i>
            </div>
            <div class="tooltip-value" style="margin-top: -4px;">${roundedMax} <span>mm (max)</span></div>
            <div class="station-list">
                ${stationListHtml}
            </div>
        `;

        // Explicit event listener for close button (avoids inline CSP blocks)
        const closeBtn = slewTooltip.querySelector('.close-slew-btn');
        if (closeBtn) closeBtn.addEventListener('click', (e) => { e.stopPropagation(); slewTooltip.classList.remove('visible'); });

        
        // Position tooltip
        const rect = statMaxSlew.getBoundingClientRect();
        
        // Center horizontally above the element
        let left = rect.left + window.scrollX + (rect.width / 2) - 130; // 130 is half of 260px (min-width)
        let top = rect.top + window.scrollY - 150; // estimate height, adjust below if needed
        
        // Adjust bounds
        if (left < 10) left = 10;
        if (left + 270 > window.innerWidth) left = window.innerWidth - 275;
        
        // If it goes above the viewport, show it below instead
        if (top < window.scrollY + 10) {
            top = rect.bottom + window.scrollY + 15;
        }
        
        slewTooltip.style.left = `${left}px`;
        slewTooltip.style.top = `${top}px`;
        slewTooltip.classList.add('visible');
        
        // Recalculate exact position after rendering to account for actual offsetHeight
        setTimeout(() => {
            if (slewTooltip.classList.contains('visible')) {
                const actualHeight = slewTooltip.offsetHeight;
                let finalTop = rect.top + window.scrollY - actualHeight - 12;
                if (finalTop < window.scrollY + 10) {
                    finalTop = rect.bottom + window.scrollY + 12;
                }
                slewTooltip.style.top = `${finalTop}px`;
            }
        }, 0);
    });
    
    
}



  // Check for Updates
  const btnCheckUpdate = document.getElementById('btn-check-update');
  if (btnCheckUpdate) {
      btnCheckUpdate.addEventListener('click', async () => {
          btnCheckUpdate.disabled = true;
          const originalHTML = btnCheckUpdate.innerHTML;
          btnCheckUpdate.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Checking...';
          
          try {
              const res = await window.electronAPI.checkForUpdates();
              if (res.success) {
                  // If update is available, the main process will show a dialog.
                  // We just reset the button after a delay so it doesn't stay spinning forever.
                  setTimeout(() => {
                      btnCheckUpdate.disabled = false;
                      btnCheckUpdate.innerHTML = originalHTML;
                  }, 3000);
              } else {
                  showStatus(`Update check failed: ${res.error}`, "error");
                  btnCheckUpdate.disabled = false;
                  btnCheckUpdate.innerHTML = originalHTML;
              }
          } catch (e) {
              showStatus(`Update check failed: ${e.message}`, "error");
              btnCheckUpdate.disabled = false;
              btnCheckUpdate.innerHTML = originalHTML;
          }
      });
  }

  // UI and Modals Logic
  window.electronAPI.getVersion().then(v => {
      document.getElementById('app-version-tag').textContent = `v${v}`;
  });

  const updateModal = document.getElementById('update-modal');
  const manualModal = document.getElementById('manual-modal');
  const changelogModal = document.getElementById('changelog-modal');
  const creditsModal = document.getElementById('credits-modal');

  document.getElementById('btn-check-updates').addEventListener('click', async () => {
      const btn = document.getElementById('btn-check-updates');
      const originalText = '<i class="fa-solid fa-cloud-arrow-down"></i> Updates';
      btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Checking...';
      btn.disabled = true;
      
      try {
          const result = await window.electronAPI.checkForUpdates();
          if (result && !result.success) {
              showToast("Update error: " + result.error, "error");
              btn.innerHTML = originalText;
              btn.disabled = false;
          }
      } catch (err) {
          showToast("Update error: " + err.message, "error");
          btn.innerHTML = originalText;
          btn.disabled = false;
      }
      
      // Events update-available, update-not-available, or update-error will reset the button if successful
      setTimeout(() => {
          if (btn.disabled) {
              btn.innerHTML = originalText;
              btn.disabled = false;
          }
      }, 5000);
  });

  document.getElementById('btn-help').addEventListener('click', () => {
      manualModal.classList.remove('hidden');
  });
  document.getElementById('close-manual').addEventListener('click', () => {
      manualModal.classList.add('hidden');
  });

  document.getElementById('btn-changelog').addEventListener('click', () => {
      changelogModal.classList.remove('hidden');
  });
  document.getElementById('close-changelog').addEventListener('click', () => {
      changelogModal.classList.add('hidden');
  });

  document.getElementById('btn-credits').addEventListener('click', () => {
      creditsModal.classList.remove('hidden');
  });
  document.getElementById('close-credits').addEventListener('click', () => {
      creditsModal.classList.add('hidden');
  });

  // Updater logic
  window.electronAPI.onUpdateAvailable((version) => {
      const btn = document.getElementById('btn-check-updates');
      btn.innerHTML = '<i class="fa-solid fa-cloud-arrow-down" style="color: #60a5fa;"></i> Updates';
      btn.disabled = false;
      
      document.getElementById('update-version-text').textContent = `Version ${version} is available!`;
      updateModal.classList.remove('hidden');
  });

  document.getElementById('btn-update-cancel').addEventListener('click', () => {
      updateModal.classList.add('hidden');
  });

  document.getElementById('btn-update-download').addEventListener('click', () => {
      document.getElementById('update-action-container').classList.add('hidden');
      document.getElementById('update-progress-container').classList.remove('hidden');
      window.electronAPI.downloadUpdate();
  });

  window.electronAPI.onUpdateProgress((percent) => {
      document.getElementById('update-progress-fill').style.width = `${percent}%`;
      document.getElementById('update-progress-text').textContent = `Downloading: ${Math.round(percent)}%`;
  });

  window.electronAPI.onUpdateDownloaded(() => {
      document.getElementById('update-progress-container').classList.add('hidden');
      document.getElementById('update-install-container').classList.remove('hidden');
  });

  document.getElementById('btn-update-install').addEventListener('click', () => {
      window.electronAPI.installUpdate();
  });

window.electronAPI.onUpdateNotAvailable(() => {
    const btn = document.getElementById('btn-check-updates');
    if(btn) {
        btn.innerHTML = '<i class="fa-solid fa-cloud-arrow-down"></i> Updates';
        btn.disabled = false;
    }
    showToast("You are using the latest version", "success"); console.log("UPDATE NOT AVAILABLE FIRED!");
});
window.electronAPI.onUpdateError((err) => {
    const btn = document.getElementById('btn-check-updates');
    if(btn) {
        btn.innerHTML = '<i class="fa-solid fa-cloud-arrow-down"></i> Updates';
        btn.disabled = false;
    }
    showToast("Update error: " + err, "error");
});


// Opt mode event listener
const optModeSelect = document.getElementById('opt-mode');
const hardConstraintsGroup = document.getElementById('hard-constraints-group');
if (optModeSelect && hardConstraintsGroup) {
    optModeSelect.addEventListener('change', () => {
        if (optModeSelect.value === 'hard') {
            hardConstraintsGroup.classList.remove('hidden');
            renderCompoundInputs();
        } else {
            hardConstraintsGroup.classList.add('hidden');
        }
    });
}

function renderCompoundInputs() {
    const container = document.getElementById('compound-inputs-container');
    if(!container) return;
    const numEl = document.getElementById('num-compounds');
    const num = numEl ? parseInt(numEl.value) : 1;
    container.innerHTML = '';
    
    for (let i = 0; i < num; i++) {
        const row = document.createElement('div');
        row.style.display = 'flex';
        row.style.gap = '10px';
        row.innerHTML = `
            <div style="flex: 1;">
                <label style="font-size: 0.8rem; margin-bottom: 2px;">Start Stn (C${i+1}):</label>
                <input type="text" id="hard-start-input-${i}" placeholder="e.g. 5" style="width: 100%; box-sizing: border-box; min-width: 0;">
            </div>
            <div style="flex: 1;">
                <label style="font-size: 0.8rem; margin-bottom: 2px;">End Stn (C${i+1}):</label>
                <input type="text" id="hard-end-input-${i}" placeholder="e.g. 15" style="width: 100%; box-sizing: border-box; min-width: 0;">
            </div>
        `;
        container.appendChild(row);
    }
}

const numCompoundsEl = document.getElementById('num-compounds');
if(numCompoundsEl) {
    numCompoundsEl.addEventListener('change', renderCompoundInputs);
}











// Custom Title Bar Controls
document.addEventListener('DOMContentLoaded', () => {
    const btnMinimize = document.getElementById('btn-minimize');
    const btnMaximize = document.getElementById('btn-maximize');
    const btnClose = document.getElementById('btn-close');

    if (btnMinimize && window.electronAPI && window.electronAPI.windowMinimize) {
        btnMinimize.addEventListener('click', () => {
            window.electronAPI.windowMinimize();
        });
    }

    if (btnMaximize && window.electronAPI && window.electronAPI.windowMaximize) {
        btnMaximize.addEventListener('click', () => {
            window.electronAPI.windowMaximize();
        });
    }

    if (btnClose && window.electronAPI && window.electronAPI.windowClose) {
        btnClose.addEventListener('click', () => {
            window.electronAPI.windowClose();
        });
    }
});


// ==========================================
// Curve Layout — X-Scale Compression View
// ==========================================
let layoutData = { existing: [], proposed: [] };
let zoom = 1.0;
let panX = 0;
let panY = 0;
let isPanning = false;
let startX = 0;
let startY = 0;
let xScale = 1.0;  // X-axis compression factor (1 = true, 0.1 = 1:10)
let curveFlipped = false;  // Flip curve direction (mirror Y)

function calculateLayoutData() {
    if (curveData.length === 0) return { existing: [], proposed: [] };
    
    let d = 10;
    if (curveData.length > 1) {
        const stn0 = parseFloat(curveData[0].stn);
        const stn1 = parseFloat(curveData[1].stn);
        if (!isNaN(stn0) && !isNaN(stn1) && stn1 > stn0) {
            d = stn1 - stn0;
            if (d <= 5) d = 10;
        }
    }
    
    const N = curveData.length;
    
    // ---- Step 1: Angular integration for existing track (true 2D) ----
    const ex2D = [];
    let xE = 0, yE = 0, thetaE = 0;
    curveData.forEach((row) => {
        ex2D.push({ x: xE, y: yE, theta: thetaE });
        const dTheta = (parseFloat(row.exg) || 0) / (500 * d);
        thetaE += dTheta;
        xE += d * Math.cos(thetaE);
        yE += d * Math.sin(thetaE);
    });
    
    // ---- Step 2: Angular integration for proposed track (true 2D) ----
    const pr2D = [];
    let xP = 0, yP = 0, thetaP = 0;
    curveData.forEach((row) => {
        pr2D.push({ x: xP, y: yP });
        const dTheta = (parseFloat(row.pro) || 0) / (500 * d);
        thetaP += dTheta;
        xP += d * Math.cos(thetaP);
        yP += d * Math.sin(thetaP);
    });

    // ---- Step 3: Align proposed endpoints to existing ----
    if (N >= 2) {
        const exEnd = ex2D[N - 1];
        const prEnd = pr2D[N - 1];
        const exLen = Math.hypot(exEnd.x, exEnd.y);
        const prLen = Math.hypot(prEnd.x, prEnd.y);

        if (prLen > 0.001 && exLen > 0.001) {
            const exAngle = Math.atan2(exEnd.y, exEnd.x);
            const prAngle = Math.atan2(prEnd.y, prEnd.x);
            const dAngle = exAngle - prAngle;
            const scale = exLen / prLen;
            const cosA = Math.cos(dAngle);
            const sinA = Math.sin(dAngle);

            pr2D.forEach(pt => {
                const ox = pt.x, oy = pt.y;
                pt.x = (ox * cosA - oy * sinA) * scale;
                pt.y = (ox * sinA + oy * cosA) * scale;
            });
        }
    }

    // ---- Step 4: Project both tracks into chord-aligned coordinates ----
    // The chord goes from the first to the last existing station.
    // X_chord = distance along chord direction, Y_chord = perpendicular offset.
    // Then we REPLACE X_chord with arc length for uniform spacing.
    
    const x0 = ex2D[0].x, y0 = ex2D[0].y;
    const xN = ex2D[N - 1].x, yN = ex2D[N - 1].y;
    const chordAngle = Math.atan2(yN - y0, xN - x0);
    const cosC = Math.cos(chordAngle);
    const sinC = Math.sin(chordAngle);
    
    const existing = [];
    const proposed = [];
    
    for (let i = 0; i < N; i++) {
        const arcLen = i * d;  // Perfectly uniform arc-length spacing
        
        // Existing: perpendicular offset from chord
        const dxE = ex2D[i].x - x0;
        const dyE = ex2D[i].y - y0;
        const perpE = -dxE * sinC + dyE * cosC;  // signed perp distance
        
        existing.push({
            stn: curveData[i].stn,
            exg: parseFloat(curveData[i].exg) || 0,
            pro: curveData[i].pro,
            slew: parseFloat(curveData[i].corrSlew) || 0,
            x: arcLen,
            y: perpE
        });
        
        // Proposed track: use LOCAL track perpendicular at each existing station.
        // Correctly handles both RH and LH without sign inversion at transitions.
        //
        // Canvas convention: Y increases DOWNWARD. Positive Y = visually DOWN = RIGHT.
        // For a track with heading theta:
        //   Right-perpendicular vector = (-sin(theta), cos(theta)) in this canvas.
        //   Because for theta=0 (going east): (-sin(0), cos(0)) = (0, +1) = downward = RIGHT [OK]
        //
        // local_perp = dot(displacement, right_perp_vector)
        //   > 0 => proposed displaced to the RIGHT of track => perpP > perpE (lower on canvas) [OK]
        //   < 0 => proposed displaced to the LEFT  of track => perpP < perpE (higher on canvas) [OK]
        // So: perpP = perpE + local_perp
        const thetaLocal = ex2D[i].theta;
        const dispX = pr2D[i].x - ex2D[i].x;
        const dispY = pr2D[i].y - ex2D[i].y;
        const local_perp = dispX * (-Math.sin(thetaLocal)) + dispY * Math.cos(thetaLocal);
        const perpP = perpE + local_perp;

        proposed.push({
            stn: curveData[i].stn,
            x: arcLen,
            y: perpP
        });
    }
    
    return { existing, proposed };
}

function getScaledLayoutData() {
    const flipSign = curveFlipped ? -1 : 1;
    
    const exPts = layoutData.existing.map(pt => ({
        ...pt,
        x: pt.x * xScale,
        y: pt.y * flipSign
    }));
    
    const prPts = layoutData.proposed.map(pt => ({
        ...pt,
        x: pt.x * xScale,
        y: pt.y * flipSign
    }));
    
    return { exPts, prPts };
}


function syncCurveFlipped() {
    const dirMode = document.getElementById('curve-direction') ? document.getElementById('curve-direction').value : 'AUTO';

    // The layout geometry naturally encodes direction from versine signs via angular integration:
    //   Positive versines -> track bends in +Y (RH curve).
    //   Negative versines -> track bends in -Y (LH curve).
    // S-curves (reverse curves) are handled automatically by the sign changes mid-curve.
    // We only apply a canvas flip when an explicit override is chosen.

    if (dirMode === 'LH') {
        // User declared this is a LH curve (versines entered as positive but physical = LH).
        // Flip the whole layout so it bends left/upward consistently with the table.
        curveFlipped = true;
    } else {
        // AUTO or RH: trust the raw versine signs. The angular integration already
        // correctly bends the layout in the right direction for both simple and S-curves.
        curveFlipped = false;
    }

    const flipBtn = document.getElementById('flip-curve-btn');
    if (flipBtn) {
        flipBtn.classList.toggle('active', curveFlipped);
    }
}

function resetLayoutView() {
    const canvas = document.getElementById('chart-layout');
    if (!canvas || layoutData.existing.length === 0) return;
    
    // Compute bounding box from the SCALED data so auto-fit works correctly
    const { exPts, prPts } = getScaledLayoutData();
    
    const allX = [...exPts.map(p => p.x), ...prPts.map(p => p.x)];
    const allY = [...exPts.map(p => p.y), ...prPts.map(p => p.y)];
    
    const minX = Math.min(...allX);
    const maxX = Math.max(...allX);
    const minY = Math.min(...allY);
    const maxY = Math.max(...allY);
    
    const rangeX = maxX - minX || 1;
    const rangeY = maxY - minY || 1;
    
    const centerX = (minX + maxX) / 2;
    const centerY = (minY + maxY) / 2;
    
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    canvas.width = w;
    canvas.height = h;
    
    const scaleX = (w * 0.85) / rangeX;
    const scaleY = (h * 0.85) / rangeY;
    zoom = Math.min(scaleX, scaleY);
    
    panX = w / 2 - centerX * zoom;
    panY = h / 2 - centerY * zoom;
    
    drawLayout();
}

// ---- Natural Cubic Spline ----
// Solves for second derivatives (moments) using Thomas algorithm.
// Natural boundary: M[0] = M[n-1] = 0 (zero curvature at ends).
// This minimizes total bending energy, matching real rail behaviour.
function solveTridiagonalMoments(values) {
    const n = values.length;
    if (n < 3) return new Array(n).fill(0);
    
    // RHS: d[i] = 6 * (y[i+1] - 2*y[i] + y[i-1])
    const d = new Array(n).fill(0);
    for (let i = 1; i < n - 1; i++) {
        d[i] = 6 * (values[i + 1] - 2 * values[i] + values[i - 1]);
    }
    
    // Thomas algorithm for tridiagonal system:
    // 1*M[i-1] + 4*M[i] + 1*M[i+1] = d[i], i = 1..n-2
    const c = new Array(n).fill(0);
    const dd = new Array(n).fill(0);
    
    c[1] = 1 / 4;
    dd[1] = d[1] / 4;
    
    for (let i = 2; i < n - 1; i++) {
        const w = 4 - c[i - 1];
        c[i] = 1 / w;
        dd[i] = (d[i] - dd[i - 1]) / w;
    }
    
    const M = new Array(n).fill(0);
    M[n - 2] = dd[n - 2];
    for (let i = n - 3; i >= 1; i--) {
        M[i] = dd[i] - c[i] * M[i + 1];
    }
    
    return M;
}

// Draw a natural cubic spline path through points on a canvas context.
// Samples each segment at multiple points for smooth rendering.
function naturalCubicSplinePath(ctx, points) {
    const n = points.length;
    if (n < 2) return;
    if (n === 2) {
        ctx.moveTo(points[0].x, points[0].y);
        ctx.lineTo(points[1].x, points[1].y);
        return;
    }
    
    const xv = points.map(p => p.x);
    const yv = points.map(p => p.y);
    const Mx = solveTridiagonalMoments(xv);
    const My = solveTridiagonalMoments(yv);
    
    ctx.moveTo(points[0].x, points[0].y);
    
    const steps = 12; // sub-samples per segment
    for (let i = 0; i < n - 1; i++) {
        for (let s = 1; s <= steps; s++) {
            const u = s / steps;
            const u1 = 1 - u;
            
            // Natural cubic spline formula (uniform h = 1):
            // S(u) = M[i]*(1-u)^3/6 + M[i+1]*u^3/6
            //      + (y[i] - M[i]/6)*(1-u) + (y[i+1] - M[i+1]/6)*u
            const sx = Mx[i] * u1*u1*u1 / 6 + Mx[i+1] * u*u*u / 6
                     + (xv[i] - Mx[i] / 6) * u1 + (xv[i+1] - Mx[i+1] / 6) * u;
            const sy = My[i] * u1*u1*u1 / 6 + My[i+1] * u*u*u / 6
                     + (yv[i] - My[i] / 6) * u1 + (yv[i+1] - My[i+1] / 6) * u;
            
            ctx.lineTo(sx, sy);
        }
    }
}

function drawLayout() {
    const canvas = document.getElementById('chart-layout');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (layoutData.existing.length === 0) {
        ctx.fillStyle = '#64748b';
        ctx.font = '14px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('Enter data and optimize to view curve layout', canvas.width / 2, canvas.height / 2);
        ctx.textAlign = 'start';
        return;
    }
    
    // Get scaled point arrays
    const { exPts, prPts } = getScaledLayoutData();
    
    ctx.save();
    
    drawGrid(ctx, canvas);
    
    // 1. Draw Existing Track (solid blue, smooth spline)
    ctx.beginPath();
    ctx.strokeStyle = '#3b82f6';
    ctx.lineWidth = 1.5;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    const mappedEx = exPts.map(p => ({ x: p.x * zoom + panX, y: p.y * zoom + panY }));
    naturalCubicSplinePath(ctx, mappedEx);
    ctx.stroke();
    
    // 2. Draw Proposed Track (dashed green, smooth spline)
    ctx.beginPath();
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 1.5;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.setLineDash([8, 5]);
    const mappedPr = prPts.map(p => ({ x: p.x * zoom + panX, y: p.y * zoom + panY }));
    naturalCubicSplinePath(ctx, mappedPr);
    ctx.stroke();
    ctx.setLineDash([]);
    
    // 3. Draw Station Markers
    exPts.forEach((pt, idx) => {
        // Existing point (blue dot)
        ctx.beginPath();
        ctx.fillStyle = '#60a5fa';
        ctx.arc(pt.x * zoom + panX, pt.y * zoom + panY, 3.5, 0, 2 * Math.PI);
        ctx.fill();
        
        // Proposed point (green dot)
        const pp = prPts[idx];
        ctx.beginPath();
        ctx.fillStyle = '#f87171';
        ctx.arc(pp.x * zoom + panX, pp.y * zoom + panY, 2.5, 0, 2 * Math.PI);
        ctx.fill();
        
        // Station labels at sufficient zoom
        if (zoom > 1.5) {
            ctx.fillStyle = '#94a3b8';
            ctx.font = '10px sans-serif';
            ctx.fillText(layoutData.existing[idx].stn, pt.x * zoom + panX + 6, pt.y * zoom + panY - 6);
        }
    });
    
    ctx.restore();
    
    // 4. Draw Legend (screen-space)
    drawLayoutLegend(ctx, canvas);
}

function drawLayoutLegend(ctx, canvas) {
    const lx = 12, ly = 12;
    const lw = 240, lh = 80;
    
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.beginPath();
    ctx.roundRect(lx, ly, lw, lh, 6);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 1;
    ctx.stroke();
    
    const tx = lx + 12;
    let ty = ly + 20;
    
    // Existing line
    ctx.strokeStyle = '#3b82f6';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(tx + 24, ty);
    ctx.stroke();
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '11px sans-serif';
    ctx.fillText('Existing Alignment', tx + 32, ty + 4);
    
    ty += 22;
    
    // Proposed line (dashed)
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(tx + 24, ty);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText('Proposed Alignment', tx + 32, ty + 4);
    
    ty += 22;
    
    // X-Scale info
    ctx.fillStyle = '#94a3b8';
    ctx.font = '10px sans-serif';
    const scaleLabel = xScale === 1 ? '1:1 (True Scale)' : `1:${Math.round(1/xScale)} (Curve length compressed)`;
    ctx.fillText('X-Scale: ' + scaleLabel, tx, ty + 2);
}

function drawGrid(ctx, canvas) {
    const w = canvas.width;
    const h = canvas.height;
    
    const minX = -panX / zoom;
    const maxX = (w - panX) / zoom;
    const minY = -panY / zoom;
    const maxY = (h - panY) / zoom;
    
    let gridSpacing = 50;
    if (zoom > 10) gridSpacing = 5;
    else if (zoom > 4) gridSpacing = 10;
    else if (zoom > 1.5) gridSpacing = 25;
    else if (zoom < 0.5) gridSpacing = 100;
    else if (zoom < 0.1) gridSpacing = 500;
    
    const startGX = Math.floor(minX / gridSpacing) * gridSpacing;
    const endGX = Math.ceil(maxX / gridSpacing) * gridSpacing;
    const startGY = Math.floor(minY / gridSpacing) * gridSpacing;
    const endGY = Math.ceil(maxY / gridSpacing) * gridSpacing;
    
    ctx.strokeStyle = (typeof isLightMode !== 'undefined' && isLightMode) ? 'rgba(0, 0, 0, 0.1)' : 'rgba(255, 255, 255, 0.05)';
    ctx.lineWidth = 1;
    
    for (let gx = startGX; gx <= endGX; gx += gridSpacing) {
        ctx.beginPath();
        ctx.moveTo(gx * zoom + panX, minY * zoom + panY);
        ctx.lineTo(gx * zoom + panX, maxY * zoom + panY);
        ctx.stroke();
    }
    for (let gy = startGY; gy <= endGY; gy += gridSpacing) {
        ctx.beginPath();
        ctx.moveTo(minX * zoom + panX, gy * zoom + panY);
        ctx.lineTo(maxX * zoom + panX, gy * zoom + panY);
        ctx.stroke();
    }
}

// ==========================================
// Canvas Initialization and Event Setup
// ==========================================
document.addEventListener('DOMContentLoaded', () => {
    const canvas = document.getElementById('chart-layout');
    const tooltip = document.getElementById('layout-tooltip');
    if (tooltip) document.body.appendChild(tooltip); // Move to body to fix 'position: fixed' containing block issue
    if (!canvas) return;
    
    // X-Scale buttons
    document.querySelectorAll('.xscale-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.xscale-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            xScale = parseFloat(btn.dataset.scale);
            resetLayoutView();
        });
    });

// Flip curve direction button
const flipBtn = document.getElementById('flip-curve-btn');
if (flipBtn) {
    flipBtn.addEventListener('click', () => {
        curveFlipped = !curveFlipped;
        flipBtn.classList.toggle('active', curveFlipped);
        resetLayoutView();
    });
}
    
    document.getElementById('btn-zoom-in').addEventListener('click', () => {
        const w = canvas.width;
        const h = canvas.height;
        const cx = w / 2;
        const cy = h / 2;
        const dataX = (cx - panX) / zoom;
        const dataY = (cy - panY) / zoom;
        
        zoom *= 1.25;
        panX = cx - dataX * zoom;
        panY = cy - dataY * zoom;
        drawLayout();
    });
    
    document.getElementById('btn-zoom-out').addEventListener('click', () => {
        const w = canvas.width;
        const h = canvas.height;
        const cx = w / 2;
        const cy = h / 2;
        const dataX = (cx - panX) / zoom;
        const dataY = (cy - panY) / zoom;
        
        zoom /= 1.25;
        panX = cx - dataX * zoom;
        panY = cy - dataY * zoom;
        drawLayout();
    });
    
    document.getElementById('btn-reset-zoom').addEventListener('click', () => {
        resetLayoutView();
    });
    
    canvas.addEventListener('mousedown', (e) => {
        if (e.button === 0) {
            isPanning = true;
            canvas.style.cursor = 'grabbing';
            const rect = canvas.getBoundingClientRect();
            startX = (e.clientX - rect.left) - panX;
            startY = (e.clientY - rect.top) - panY;
        }
    });
    
    canvas.addEventListener('mousemove', (e) => {
        if (isPanning) {
            const rect = canvas.getBoundingClientRect();
            panX = (e.clientX - rect.left) - startX;
            panY = (e.clientY - rect.top) - startY;
            drawLayout();
            if (tooltip) { tooltip.style.display = 'none'; tooltip.classList.remove('visible'); }
            return;
        }
        
        if (!layoutData || !layoutData.existing || layoutData.existing.length === 0) return;
        
        const rect = canvas.getBoundingClientRect();
        const cssX = e.clientX - rect.left;
        const cssY = e.clientY - rect.top;
        
        // Convert mouse CSS position to data-space coordinates
        // The canvas transform is: ctx.translate(panX, panY) then ctx.scale(zoom, zoom)
        // So screen = data * zoom + pan  =>  data = (screen - pan) / zoom
        // But panX/panY are set from clientX, so screen coords are also CSS-relative
        const dataX = (cssX - panX) / zoom;
        const dataY = (cssY - panY) / zoom;
        
        // Hit-test in data space against scaled points
        const { exPts } = getScaledLayoutData();
        let closest = null;
        let minDist = 20 / zoom;  // 20 CSS pixels converted to data-space distance
        
        exPts.forEach((pt, idx) => {
            const dist = Math.hypot(pt.x - dataX, pt.y - dataY);
            if (dist < minDist) {
                minDist = dist;
                closest = { pt: layoutData.existing[idx], idx };
            }
        });
        
        if (closest && tooltip) {
            const pt = closest.pt;
            const slewDir = getSlewDirection(pt.slew, pt.exg);
            const slewText = Math.abs(pt.slew).toFixed(0) + ' mm' + (slewDir ? ` (${slewDir})` : '');
            
            tooltip.style.display = 'block';
            tooltip.classList.add('visible');
            tooltip.style.left = (e.clientX + 15) + 'px';
            tooltip.style.top = (e.clientY - 10) + 'px';
            
            tooltip.innerHTML = '<div style="font-weight:700;color:#60a5fa;margin-bottom:6px;font-size:0.9rem;">Station ' + pt.stn + '</div>'
                + '<div style="display:flex;justify-content:space-between;gap:20px;margin-bottom:3px;"><span style="color:#94a3b8;">Existing Versine:</span> <strong>' + formatVal(pt.exg) + ' mm</strong></div>'
                + '<div style="display:flex;justify-content:space-between;gap:20px;margin-bottom:3px;"><span style="color:#94a3b8;">Proposed Versine:</span> <strong>' + formatVal(pt.pro) + ' mm</strong></div>'
                + '<div style="display:flex;justify-content:space-between;gap:20px;border-top:1px solid rgba(255,255,255,0.15);padding-top:5px;margin-top:5px;"><span style="color:#94a3b8;">Corrected Slew:</span> <strong style="color:' + (Math.abs(pt.slew) < 0.05 ? '#94a3b8' : (slewDir === 'R' ? '#60a5fa' : '#f87171')) + '">' + slewText + '</strong></div>';
        } else if (tooltip) {
            tooltip.style.display = 'none';
        }
    });
    
    canvas.addEventListener('mouseup', () => {
        isPanning = false;
        canvas.style.cursor = 'grab';
    });
    
    canvas.addEventListener('mouseleave', () => {
        isPanning = false;
        canvas.style.cursor = 'grab';
        if (tooltip) { tooltip.style.display = 'none'; tooltip.classList.remove('visible'); }
    });
    
    canvas.addEventListener('wheel', (e) => {
        e.preventDefault();
        const rect = canvas.getBoundingClientRect();
        const mouseX = e.clientX - rect.left;
        const mouseY = e.clientY - rect.top;
        
        const dataX = (mouseX - panX) / zoom;
        const dataY = (mouseY - panY) / zoom;
        
        const factor = e.deltaY < 0 ? 1.15 : 0.85;
        zoom *= factor;
        
        if (zoom < 0.01) zoom = 0.01;
        if (zoom > 1000) zoom = 1000;
        
        panX = mouseX - dataX * zoom;
        panY = mouseY - dataY * zoom;
        
        drawLayout();
    });
    
    window.addEventListener('resize', () => {
        const contentLayout = document.getElementById('content-layout');


const contentTamping = document.getElementById('content-tamping');
const tabKinematics = document.getElementById('tab-kinematics');
const contentKinematics = document.getElementById('content-kinematics');

        if (contentLayout && contentLayout.classList.contains('active')) {
            resetLayoutView();
        }
    });
});

// ==========================================
// Tamping Machine Data Interpolation
// ==========================================

function getLinearInterpolation(x, y) {
    return function(xi) {
        if (x.length === 0) return 0;
        if (x.length === 1) return y[0];
        if (xi <= x[0]) return y[0];
        if (xi >= x[x.length - 1]) return y[y.length - 1];
        
        let i = 0;
        while (i < x.length - 2 && xi > x[i+1]) i++;
        const dx = xi - x[i];
        const h = x[i+1] - x[i];
        if (h === 0) return y[i];
        return y[i] + (y[i+1] - y[i]) * (dx / h);
    };
}

function getCubicSplineInterpolation(x, y) {
    const n = x.length;
    if (n === 0) return () => 0;
    if (n === 1) return () => y[0];
    if (n === 2) return getLinearInterpolation(x, y);
    
    // 1. Calculate secant slopes
    const deltas = new Array(n - 1);
    for (let i = 0; i < n - 1; i++) {
        const dx = x[i+1] - x[i];
        deltas[i] = dx === 0 ? 0 : (y[i+1] - y[i]) / dx;
    }
    
    // 2. Calculate slopes at control points
    const d = new Array(n).fill(0);
    
    // Internal points
    for (let i = 1; i < n - 1; i++) {
        const d0 = deltas[i-1];
        const d1 = deltas[i];
        if (d0 * d1 <= 0) {
            d[i] = 0;
        } else {
            // Harmonic mean (since spacing is equal, h[i-1] = h[i] = 1)
            d[i] = (2 * d0 * d1) / (d0 + d1);
        }
    }
    
    // Endpoint boundary conditions (Fritsch-Carlson)
    d[0] = deltas[0];
    if (d[0] * deltas[1] <= 0) {
        d[0] = 0;
    }
    
    d[n-1] = deltas[n-2];
    if (d[n-1] * deltas[n-3] <= 0) {
        d[n-1] = 0;
    }
    
    // 3. Interpolation function
    return function(xi) {
        if (xi <= x[0]) return y[0];
        if (xi >= x[n - 1]) return y[n - 1];
        
        let i = 0;
        while (i < n - 2 && xi > x[i+1]) i++;
        
        const h = x[i+1] - x[i];
        if (h === 0) return y[i];
        
        const t = (xi - x[i]) / h;
        const t2 = t * t;
        const t3 = t2 * t;
        
        // Hermite basis functions
        const h00 = 2 * t3 - 3 * t2 + 1;
        const h10 = t3 - 2 * t2 + t;
        const h01 = -2 * t3 + 3 * t2;
        const h11 = t3 - t2;
        
        return y[i] * h00 + h * d[i] * h10 + y[i+1] * h01 + h * d[i+1] * h11;
    };
}


function generateTampingData() {
    if (curveData.length < 2) return;
    
    const constantInput = document.getElementById('tamping-constant');
    const versineConstant = constantInput ? parseFloat(constantInput.value) || 0.5 : 0.5;
    
    // Use simple sequential indices as X-axis for interpolation
    const n = curveData.length;
    const xAxis = [];
    for (let i = 0; i < n; i++) xAxis.push(i);
    
    const exgV = curveData.map(row => {
        const v = parseFloat(row.exg);
        return isNaN(v) ? 0 : v;
    });
    const proV = curveData.map(row => {
        const v = parseFloat(row.pro);
        return isNaN(v) ? 0 : v;
    });
    // Raw slew is physically continuous across S-curves, so we interpolate it directly.
    const slews_raw = curveData.map(row => parseFloat(row.corrSlew) || 0);
    
    const rawSE = window.globalProposedSE || new Array(n).fill(0);

    // Create interpolators using index-based X-axis
    const interpExgV = getLinearInterpolation(xAxis, exgV);
    const interpProV = getLinearInterpolation(xAxis, proV);
    const interpSlew = getCubicSplineInterpolation(xAxis, slews_raw);
    const interpSE = getLinearInterpolation(xAxis, rawSE);
    
    tampingData = [];
    
    for (let i = 0; i < n - 1; i++) {
        // Add standard station
        const stn_exg = exgV[i];
        const stn_math_slew = slews_raw[i];
        const stn_se = rawSE[i];
        
        tampingData.push({
            stn: curveData[i].stn,
            exg: formatVal(stn_exg),
            pro: formatVal(proV[i]),
            tamping: formatVal(proV[i] * versineConstant),
            slewNum: stn_math_slew,
            se: formatVal(stn_se),
            isStandard: true
        });
        
        // Add 2 intermediate stations (at 1/3 and 2/3 between indices i and i+1)
        for (let j = 1; j <= 2; j++) {
            const xi = i + j / 3.0;
            const iexg = interpExgV(xi);
            const ipro = interpProV(xi);
            const imath_slew = interpSlew(xi);
            const ise = interpSE(xi);
            
            tampingData.push({
                stn: "",
                exg: formatVal(iexg),
                pro: formatVal(ipro),
                tamping: formatVal(ipro * versineConstant),
                slewNum: imath_slew,
                se: formatVal(ise),
                isStandard: false
            });
        }
    }
    
    // Add the very last standard station
    const lastIdx = n - 1;
    const last_exg = exgV[lastIdx];
    const last_math_slew = slews_raw[lastIdx];
    const last_se = rawSE[lastIdx];
    
    tampingData.push({
        stn: curveData[lastIdx].stn,
        exg: formatVal(last_exg),
        pro: formatVal(proV[lastIdx]),
        tamping: formatVal(proV[lastIdx] * versineConstant),
        slewNum: last_math_slew,
        se: formatVal(last_se),
        isStandard: true
    });
    
    renderTampingTable();
}

function renderTampingTable() {
    const tbody = document.querySelector('#tamping-table tbody');
    if (!tbody) return;
    
    tbody.innerHTML = '';
    tampingData.forEach(row => {
        const tr = document.createElement('tr');
        
        if (row.isStandard) {
            tr.style.fontWeight = 'bold';
            tr.style.backgroundColor = 'rgba(255, 255, 255, 0.05)';
        } else {
            tr.style.color = '#94a3b8';
        }
        
        // Round slew to 1mm
        const slewRounded = Math.round(row.slewNum);
        const absSlewRounded = Math.abs(slewRounded);
        
        // Direction arrows based on physical direction: ◄ = Left, ► = Right
        let slewDisplay = '';
        let slewColor = '#94a3b8';
        if (absSlewRounded === 0) {
            slewDisplay = '0';
            slewColor = '#94a3b8';
        } else {
            const exgVal = row.exg === '' ? 0 : parseFloat(row.exg);
            const dir = getSlewDirection(slewRounded, row.exg) || (slewRounded < 0 ? "R" : "L");
            if (dir === 'L') {
                slewDisplay = '\u25C4 ' + absSlewRounded;
                slewColor = '#f87171';
            } else {
                slewDisplay = absSlewRounded + ' \u25BA';
                slewColor = '#60a5fa';
            }
        }
        
        tr.innerHTML = `
            <td style="text-align: center;">${row.stn}</td>
            <td style="text-align: center;">${row.exg}</td>
            <td style="text-align: center;">${row.pro}</td>
            <td style="text-align: center; color: ${slewColor}; white-space: nowrap;">${slewDisplay}</td>
            <td style="text-align: center; color: #c084fc;">${row.tamping}</td>
            <td style="text-align: center;">${row.se !== undefined ? row.se : '-'}</td>
        `;
        tbody.appendChild(tr);
    });
}


// Auto-update UI when Curve Direction changes
document.addEventListener('DOMContentLoaded', () => {
    const curveDirEl = document.getElementById('curve-direction');
    if (curveDirEl) {
        curveDirEl.addEventListener('change', () => {
            if (typeof syncCurveFlipped === 'function') syncCurveFlipped();
            if (typeof curveData !== 'undefined' && curveData.length > 0) {
                renderTable();
                if (typeof updateCharts === 'function') updateCharts();
                if (typeof resetLayoutView === 'function') resetLayoutView();
                if (typeof drawLayout === 'function') drawLayout();
                if (typeof renderTampingTable === 'function') renderTampingTable();
            }
        });
    }
});

/* ===================================================================== */
/*                   ADVANCED UX UX ENHANCEMENTS                         */
/* ===================================================================== */

// --- 1. Undo / Redo System ---
let undoStack = [];
let redoStack = [];

function saveState() {
    // Deep copy curveData
    const state = JSON.parse(JSON.stringify(curveData));
    undoStack.push(state);
    if (undoStack.length > 50) undoStack.shift();
    redoStack = []; // Clear redo stack on new action
    updateUndoRedoUI();
}

function undo() {
    if (undoStack.length === 0) return;
    const currentState = JSON.parse(JSON.stringify(curveData));
    redoStack.push(currentState);
    
    curveData = undoStack.pop();
    updateUndoRedoUI();
    recalculate();
    renderTable();
    updateCharts();
}

function redo() {
    if (redoStack.length === 0) return;
    const currentState = JSON.parse(JSON.stringify(curveData));
    undoStack.push(currentState);
    
    curveData = redoStack.pop();
    updateUndoRedoUI();
    recalculate();
    renderTable();
    updateCharts();
}

function updateUndoRedoUI() {
    const btnUndo = document.getElementById('btn-undo');
    const btnRedo = document.getElementById('btn-redo');
    if (btnUndo) btnUndo.disabled = undoStack.length === 0;
    if (btnRedo) btnRedo.disabled = redoStack.length === 0;
}

// Bind Undo/Redo to Buttons
const btnUndo = document.getElementById('btn-undo');
if (btnUndo) btnUndo.addEventListener('click', undo);
const btnRedo = document.getElementById('btn-redo');
if (btnRedo) btnRedo.addEventListener('click', redo);

// Keyboard Shortcuts
document.addEventListener('keydown', (e) => {
    // Save / Open project shortcuts work globally
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (typeof saveProject === 'function') saveProject();
        return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        if (typeof openProject === 'function') openProject();
        return;
    }

    // Check if user is typing inside an input field (we don't want to hijack standard text undo)
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
    
    if (e.ctrlKey && e.key === 'z') {
        e.preventDefault();
        undo();
    }
    if (e.ctrlKey && (e.key === 'y' || (e.shiftKey && e.key === 'Z'))) {
        e.preventDefault();
        redo();
    }
});

// --- Save / Open Project (.crp) ---
function buildProjectPayload() {
    const numCompoundsEl = document.getElementById('num-compounds');
    const numCompounds = numCompoundsEl ? (parseInt(numCompoundsEl.value) || 1) : 1;
    const compounds = [];
    for (let i = 0; i < numCompounds; i++) {
        const hStart = document.getElementById(`hard-start-input-${i}`);
        const hEnd = document.getElementById(`hard-end-input-${i}`);
        compounds.push({
            start: hStart ? hStart.value : '',
            end: hEnd ? hEnd.value : ''
        });
    }

    const activeBtn = document.querySelector('.main-tab-btn.active');
    const activeContent = document.querySelector('.main-content-tab.active');

    return {
        formatVersion: 1,
        savedAt: new Date().toISOString(),
        appVersion: document.getElementById('app-version-tag')?.textContent || '',
        config: {
            curveNo: document.getElementById('curve-no')?.value || '',
            curveDirection: document.getElementById('curve-direction')?.value || 'AUTO',
            stnsBefore: document.getElementById('stns-before')?.value || '',
            stnsCurve: document.getElementById('stns-curve')?.value || '',
            stnsAfter: document.getElementById('stns-after')?.value || ''
        },
        optimizer: {
            mode: document.getElementById('opt-mode')?.value || 'l2',
            slewLimit: document.getElementById('slew-limit')?.value || '',
            maxGradient: document.getElementById('max-gradient-input')?.value || '',
            numCompounds: String(numCompounds),
            compounds
        },
        kinematics: {
            chord: document.getElementById('k-chord')?.value || '20',
            gauge: document.getElementById('k-gauge')?.value || '1750',
            vmax: document.getElementById('k-vmax')?.value || '110',
            vslow: document.getElementById('k-vslow')?.value || '60',
            maxCa: document.getElementById('k-max-ca')?.value || '165',
            maxCd: document.getElementById('k-max-cd')?.value || '75',
            maxCe: document.getElementById('k-max-ce')?.value || '75',
            cantGrad: document.getElementById('k-cant-grad')?.value || '720',
            rcaRcd: document.getElementById('k-rca-rcd')?.value || '55',
            cantOverrides: JSON.parse(JSON.stringify(window.kCantOverrides || {}))
        },
        tamping: {
            constant: document.getElementById('tamping-constant')?.value || '0.5'
        },
        layout: {
            xScale: typeof xScale === 'number' ? xScale : 1.0,
            curveFlipped: Boolean(typeof curveFlipped === 'boolean' ? curveFlipped : false)
        },
        activeTab: {
            btnId: activeBtn ? activeBtn.id : 'tab-table',
            contentId: activeContent ? activeContent.id : 'content-table'
        },
        curveData: curveData.map(r => ({
            stn: r.stn,
            exg: r.exg,
            pro: r.pro,
            maxIn: r.maxIn ?? '',
            maxOut: r.maxOut ?? '',
            locked: Boolean(r.locked)
        }))
    };
}

function applyProjectData(projectData) {
    const setVal = (id, val, fallback = '') => {
        const el = document.getElementById(id);
        if (el) el.value = (val !== undefined && val !== null) ? val : fallback;
    };

    // 1. Restore Curve Configuration
    const cfg = projectData.config || {};
    setVal('curve-no', cfg.curveNo, '');
    setVal('curve-direction', cfg.curveDirection, 'AUTO');
    setVal('stns-before', cfg.stnsBefore, '');
    setVal('stns-curve', cfg.stnsCurve, '');
    setVal('stns-after', cfg.stnsAfter, '');

    // 2. Restore Optimizer Settings
    const opt = projectData.optimizer || {};
    const optMode = opt.mode || 'l2';
    setVal('opt-mode', optMode, 'l2');
    setVal('slew-limit', opt.slewLimit, '');
    setVal('max-gradient-input', opt.maxGradient, '');
    setVal('num-compounds', opt.numCompounds, '1');

    const hardGroup = document.getElementById('hard-constraints-group');
    if (hardGroup) {
        if (optMode === 'hard') {
            hardGroup.classList.remove('hidden');
            if (typeof renderCompoundInputs === 'function') renderCompoundInputs();
            if (Array.isArray(opt.compounds)) {
                opt.compounds.forEach((c, i) => {
                    setVal(`hard-start-input-${i}`, c?.start, '');
                    setVal(`hard-end-input-${i}`, c?.end, '');
                });
            }
        } else {
            hardGroup.classList.add('hidden');
        }
    }

    // 3. Restore Kinematics Settings & Manual Cant Overrides
    const kin = projectData.kinematics || {};
    setVal('k-chord', kin.chord, '20');
    setVal('k-gauge', kin.gauge, '1750');
    setVal('k-vmax', kin.vmax, '110');
    setVal('k-vslow', kin.vslow, '60');
    setVal('k-max-ca', kin.maxCa, '165');
    setVal('k-max-cd', kin.maxCd, '75');
    setVal('k-max-ce', kin.maxCe, '75');
    setVal('k-cant-grad', kin.cantGrad, '720');
    setVal('k-rca-rcd', kin.rcaRcd, '55');
    window.kCantOverrides = (kin.cantOverrides && typeof kin.cantOverrides === 'object')
        ? JSON.parse(JSON.stringify(kin.cantOverrides))
        : {};
    const resetCantBtn = document.getElementById('btn-reset-cant-overrides');
    if (resetCantBtn) {
        resetCantBtn.style.display = Object.keys(window.kCantOverrides).length > 0 ? 'block' : 'none';
    }

    // 4. Restore Tamping Settings
    const tamp = projectData.tamping || {};
    setVal('tamping-constant', tamp.constant, '0.5');

    // 5. Restore Curve Data Grid & Reset History
    curveData = (projectData.curveData || []).map(r => ({
        stn: String(r.stn ?? ''),
        exg: Number(r.exg) || 0,
        pro: Number(r.pro) || 0,
        maxIn: (r.maxIn !== undefined && r.maxIn !== null) ? String(r.maxIn) : '',
        maxOut: (r.maxOut !== undefined && r.maxOut !== null) ? String(r.maxOut) : '',
        locked: Boolean(r.locked)
    }));
    undoStack = [];
    redoStack = [];
    updateUndoRedoUI();

    if (curveData.length > 0) {
        recalculate();
        renderTable(); // Also triggers renderKinematics()
        updateCharts();
        if (typeof generateTampingData === 'function') generateTampingData();
        btnOptimize.disabled = false;
        btnExportExcel.disabled = false;
    } else {
        clearWorkspaceDisplay(true);
    }

    // 6. Restore Layout View Options after recalculate()
    const lay = projectData.layout || {};
    if (typeof lay.xScale === 'number' && !isNaN(lay.xScale)) {
        xScale = lay.xScale;
        document.querySelectorAll('.xscale-btn').forEach(btn => {
            btn.classList.toggle('active', parseFloat(btn.dataset.scale) === xScale);
        });
    }
    if (typeof lay.curveFlipped === 'boolean') {
        curveFlipped = lay.curveFlipped;
        const flipBtn = document.getElementById('flip-curve-btn');
        if (flipBtn) flipBtn.classList.toggle('active', curveFlipped);
    }

    // 7. Restore Active Tab where user left off
    const tabInfo = projectData.activeTab || {};
    const btnId = (tabInfo.btnId && document.getElementById(tabInfo.btnId)) ? tabInfo.btnId : 'tab-table';
    const contentId = (tabInfo.contentId && document.getElementById(tabInfo.contentId)) ? tabInfo.contentId : 'content-table';
    switchTab(btnId, contentId);

    if (optStatus) optStatus.classList.add('hidden');
}

async function saveProject() {
    const curveNoVal = document.getElementById('curve-no')?.value.trim() || '';
    const hasConfig = Boolean(curveNoVal || document.getElementById('stns-curve')?.value.trim());
    if (curveData.length === 0 && !hasConfig) {
        showToast('No project data to save.', 'error');
        return;
    }

    const safeName = curveNoVal ? curveNoVal.replace(/[\\/:*?"<>|]/g, '_') : 'Curve_Realignment';
    const defaultPath = currentProjectPath || `${safeName}_Project.crp`;
    const payload = buildProjectPayload();
    const res = await window.electronAPI.saveProject(JSON.stringify(payload, null, 2), defaultPath);
    if (res && res.success) {
        currentProjectPath = res.filePath;
        showToast('Project saved successfully!', 'success');
    } else if (res && res.error) {
        showToast(`Save project failed: ${res.error}`, 'error');
    }
}

async function openProject() {
    const res = await window.electronAPI.openProject();
    if (res && res.success && res.data) {
        try {
            applyProjectData(res.data);
            currentProjectPath = res.filePath || null;
            showToast('Project opened successfully!', 'success');
        } catch (err) {
            console.error('Open project error:', err);
            showToast(`Failed to restore project: ${err.message}`, 'error');
        }
    } else if (res && res.error) {
        showToast(`Open project failed: ${res.error}`, 'error');
    }
}

if (btnSaveProject) btnSaveProject.addEventListener('click', saveProject);
if (btnOpenProject) btnOpenProject.addEventListener('click', openProject);

// --- 2. Theme Toggle ---
let isLightMode = false;
const btnThemeToggle = document.getElementById('btn-theme-toggle');

if (btnThemeToggle) {
    btnThemeToggle.addEventListener('click', () => {
        isLightMode = !isLightMode;
        if (isLightMode) {
            document.body.setAttribute('data-theme', 'light');
            btnThemeToggle.innerHTML = '<i class="fa-solid fa-sun"></i>';
        } else {
            document.body.removeAttribute('data-theme');
            btnThemeToggle.innerHTML = '<i class="fa-solid fa-moon"></i>';
        }
        applyThemeToCharts();
    });
}

function applyThemeToCharts() {
    const gridColor = isLightMode ? 'rgba(0, 0, 0, 0.1)' : 'rgba(255, 255, 255, 0.05)';
    const tickColor = isLightMode ? '#475569' : '#94a3b8';
    const legendColor = isLightMode ? '#0f172a' : '#f8fafc';

    [chartVersines, chartSlews].forEach(chart => {
        if (!chart) return;
        if (chart.options.scales.x) {
            chart.options.scales.x.grid.color = gridColor;
            chart.options.scales.x.ticks.color = tickColor;
        }
        if (chart.options.scales.y) {
            chart.options.scales.y.grid.color = gridColor;
            chart.options.scales.y.ticks.color = tickColor;
        }
        if (chart.options.plugins.legend) {
            chart.options.plugins.legend.labels.color = legendColor;
        }
        chart.update();
    });
    if (typeof updateLayoutChart === 'function') updateLayoutChart();
}



// --- KINEMATICS & CANT LOGIC ---
// Manual cant override store: key = station-index, value = mm
window.kCantOverrides = {};

function renderKinematics() {
    const tbody = document.querySelector('#kinematics-table tbody');
    if (!tbody) return;
    
    if (curveData.length === 0) {
        tbody.innerHTML = '<tr><td colspan="13" class="empty-state">No data available.</td></tr>';
        return;
    }
    
    // Get parameters
    const chord = parseFloat(document.getElementById('k-chord').value) || 20;
    const gauge = parseFloat(document.getElementById('k-gauge').value) || 1750;
    const vmax = parseFloat(document.getElementById('k-vmax').value) || 130;
    const vslow = parseFloat(document.getElementById('k-vslow').value) || 30;
    
    const max_ca = parseFloat(document.getElementById('k-max-ca').value) || 165;
    const max_cd = parseFloat(document.getElementById('k-max-cd').value) || 100;
    const max_ce = parseFloat(document.getElementById('k-max-ce').value) || 75;
    const cant_grad_limit = parseFloat(document.getElementById('k-cant-grad').value) || 360;
    const rca_limit = parseFloat(document.getElementById('k-rca-rcd').value) || 55;
    const rcd_limit = parseFloat(document.getElementById('k-rca-rcd').value) || 55; 
    
    // Helper to format values
    const fmt = (val) => isNaN(val) || !isFinite(val) ? '-' : val.toFixed(1);
    
    const dist_between_stns = chord / 2.0;
    const N = curveData.length;
    
    let target_ca = new Array(N).fill(0);
    let signed_ca_arr = new Array(N).fill(0);
    let max_step = Math.floor((1000 * dist_between_stns) / cant_grad_limit);
    let radii = new Array(N).fill(Infinity);
    let eq_vmax_arr = new Array(N).fill(0);
    let eq_vslow_arr = new Array(N).fill(0);

    // Calculate Radii and Equilibrium Cant (Needed for HTML output)
    for (let i = 0; i < N; i++) {
        let v_raw = curveData[i].pro;
        let v_abs = Math.abs(v_raw);
        radii[i] = v_abs > 0.1 ? (1000 * chord * chord) / (8 * v_abs) : Infinity;
        eq_vmax_arr[i] = radii[i] === Infinity ? 0 : (gauge * vmax * vmax) / (127 * radii[i]);
        eq_vslow_arr[i] = radii[i] === Infinity ? 0 : (gauge * vslow * vslow) / (127 * radii[i]);
    }

    // 1. NEW SE Generation Algorithm (Geometry-Aware)
    try {
    let max_step_unrounded = (1000 * dist_between_stns) / cant_grad_limit; 
    
    // Step 1a: Segment the curve into Circular Regions
    let circulars = [];
    let i_seg = 0;
    while (i_seg < N) {
        let v = Math.abs(curveData[i_seg].pro);
        if (v > 1.0) {
            let j = i_seg;
            let ref_v = v; // anchor to FIRST versine in potential plateau
            let c_min = v, c_max = v;
            while (j < N && Math.abs(curveData[j].pro) > 1.0) {
                let v_curr = Math.abs(curveData[j].pro);
                // Only absorb if within +/-2mm of the ANCHOR versine (not running max-min)
                if (Math.abs(v_curr - ref_v) <= 2.0) {
                    c_min = Math.min(c_min, v_curr);
                    c_max = Math.max(c_max, v_curr);
                    j++;
                } else {
                    break;
                }
            }
            if (j - i_seg >= 3) { // At least 3 stations to be considered a circular plateau
                let is_monotonic = true;
                let has_pos = false, has_neg = false;
                for (let k = i_seg; k < j - 1; k++) {
                    let diff = Math.abs(curveData[k+1].pro) - Math.abs(curveData[k].pro);
                    if (diff > 0) has_pos = true;
                    if (diff < 0) has_neg = true;
                }
                if (has_pos && has_neg) is_monotonic = false; 
                if (!has_pos && !has_neg) is_monotonic = false; 
                
                if (is_monotonic) {
                    let avg_slope = Math.abs(Math.abs(curveData[j-1].pro) - Math.abs(curveData[i_seg].pro)) / (j - 1 - i_seg);
                    if (avg_slope < 1.0) is_monotonic = false; // Too flat to be a transition, must be a circular curve!
                }
                
                if (!is_monotonic) {
                    circulars.push({ start: i_seg, end: j - 1, sharpest_v: c_max, length: j - i_seg });
                    i_seg = j;
                } else {
                    i_seg++; 
                }
            } else {
                i_seg++;
            }
        } else {
            i_seg++;
        }
    }
    // Group adjacent circulars into compound curve blocks to enforce compound rules
    let compound_blocks = [];
    if (circulars.length > 0) {
        let current_block = [circulars[0]];
        for (let k = 1; k < circulars.length; k++) {
            let prev = circulars[k-1];
            let curr = circulars[k];
            let has_straight = false;
            for (let s = prev.end + 1; s < curr.start; s++) {
                if (Math.abs(curveData[s].pro) <= 1.0) {
                    has_straight = true; break;
                }
            }
            if (!has_straight) {
                current_block.push(curr);
            } else {
                compound_blocks.push(current_block);
                current_block = [curr];
            }
        }
        compound_blocks.push(current_block);
    }
    
    // Calculate required SE for a specific versine at Vmax
    const get_ideal_se = (versine) => {
        let R = (1000 * chord * chord) / (8 * versine);
        let eq_mx = (gauge * vmax * vmax) / (127 * R);
        let eq_sl = (gauge * vslow * vslow) / (127 * R);
        let min_req_ca = eq_mx - max_cd;
        let ca_max = Math.min(max_ca, eq_sl + max_ce);
        let ideal = Math.max(0, Math.ceil(min_req_ca / 5.0) * 5);
        if (ideal > ca_max) ideal = Math.floor(ca_max / 5.0) * 5;
        return Math.max(0, ideal);
    };

    let ideal_ca = new Array(N).fill(0);
    
    // Step 1b: Process each compound block and assign SE to circulars
    for (let block of compound_blocks) {
        // Find sharpest circular in the block
        let sharpest_circ = block.reduce((prev, curr) => (curr.sharpest_v > prev.sharpest_v) ? curr : prev);
        let baseline_se = get_ideal_se(sharpest_circ.sharpest_v);
        
        // First pass: assign initial ideal SE to each circular (reduce if flatter)
        for (let circ of block) {
            let local_se = get_ideal_se(circ.sharpest_v);
            let final_circ_se = baseline_se;
            if (baseline_se - local_se >= 5) {
                final_circ_se = local_se;
            }
            for (let s = circ.start; s <= circ.end; s++) {
                ideal_ca[s] = final_circ_se;
            }
        }
        
        // Second pass (RIGHT-TO-LEFT): Propagate SE requirements backward.
        // If a transition gap is too short to reach the next circular's SE,
        // the previous circular must be upgraded to a stepping-stone SE
        // so that the ramp finishes by the START of the higher-SE circular.
        for (let k = block.length - 1; k >= 1; k--) {
            let right_circ = block[k];
            let left_circ  = block[k - 1];
            let right_se = ideal_ca[right_circ.start];
            let left_se  = ideal_ca[left_circ.start];
            
            // Number of steps available: trans_len transition stations PLUS the step INTO the right circular
            let trans_len = right_circ.start - left_circ.end - 1;
            let max_rise = (trans_len + 1) * max_step_unrounded;
            
            if (right_se > left_se && max_rise < (right_se - left_se)) {
                // Transition too short: compute minimum SE the LEFT circular needs
                // so that `left_se + max_rise >= right_se`
                let needed = right_se - max_rise;
                needed = Math.ceil(needed / 5) * 5; // round up to nearest 5mm
                needed = Math.max(needed, left_se);
                needed = Math.min(needed, right_se); // never exceed right circular
                if (needed > left_se) {
                    for (let s = left_circ.start; s <= left_circ.end; s++) {
                        ideal_ca[s] = needed;
                    }
                }
            }
        }
        
        // Third pass (LEFT-TO-RIGHT): Propagate SE requirements forward.
        // If a transition is too short to drop from a high-SE circular to the
        // next lower-SE circular, upgrade the right circular's SE accordingly.
        for (let k = 0; k < block.length - 1; k++) {
            let left_circ  = block[k];
            let right_circ = block[k + 1];
            let left_se  = ideal_ca[left_circ.start];
            let right_se = ideal_ca[right_circ.start];
            
            let trans_len = right_circ.start - left_circ.end - 1;
            let max_drop = (trans_len + 1) * max_step_unrounded;
            
            if (left_se > right_se && max_drop < (left_se - right_se)) {
                // Transition too short to drop: clamp right circular's SE
                let min_right = left_se - max_drop;
                min_right = Math.floor(min_right / 5) * 5; // round down to 5mm
                min_right = Math.max(min_right, right_se);
                if (min_right > right_se) {
                    for (let s = right_circ.start; s <= right_circ.end; s++) {
                        ideal_ca[s] = min_right;
                    }
                }
            }
        }
    }
    


    // Apply user manual overrides
    if (window.kCantOverrides) {
        for (let i = 0; i < N; i++) {
            if (window.kCantOverrides.hasOwnProperty(i)) {
                ideal_ca[i] = Math.abs(window.kCantOverrides[i]);
            }
        }
    }
    
    // Step 1c+1d: Build ca[] from circular SE values with transition interpolation and safety sweep
    // Also used inside the SE optimisation loop
    // Helper: check no cant-gradient violation exists anywhere (including entry to fixed circulars)
    const is_gradient_ok = (b_ca) => {
        for (let i = 1; i < N; i++) {
            if (Math.abs(b_ca[i] - b_ca[i-1]) > max_step_unrounded + 0.5) return false;
        }
        return true;
    };

    const build_ca_from_circ_ses = (circ_ses_arr) => {
        let b_ca = new Array(N).fill(0);
        let b_fixed = new Array(N).fill(false);

        // Straights fixed at 0
        for (let i = 0; i < N; i++) {
            if (Math.abs(curveData[i].pro) <= 1.0) { b_fixed[i] = true; b_ca[i] = 0; }
        }
        // Circulars fixed at their assigned SE
        for (let k = 0; k < circulars.length; k++) {
            for (let s = circulars[k].start; s <= circulars[k].end; s++) {
                b_fixed[s] = true; b_ca[s] = circ_ses_arr[k];
            }
        }
        // Manual overrides (highest priority)
        if (window.kCantOverrides) {
            for (let i = 0; i < N; i++) {
                if (window.kCantOverrides.hasOwnProperty(i)) { b_fixed[i] = true; b_ca[i] = Math.abs(window.kCantOverrides[i]); }
            }
        }
        // Linear interpolation for transition gaps
        let sc = 0;
        while (sc < N) {
            if (!b_fixed[sc]) {
                let gs = sc;
                while (sc < N && !b_fixed[sc]) sc++;
                let ge = sc - 1;
                let vl = gs > 0 ? b_ca[gs-1] : 0;
                let vr = ge < N-1 ? b_ca[ge+1] : 0;
                let glen = ge - gs + 1;
                for (let k = 0; k < glen; k++) b_ca[gs+k] = Math.round(vl + (k+1)/(glen+1) * (vr-vl));
            } else sc++;
        }
        // Safety sweep forward
        for (let i = 1; i < N; i++) {
            if (!b_fixed[i]) b_ca[i] = Math.floor(Math.min(b_ca[i], b_ca[i-1] + max_step_unrounded));
        }
        // Safety sweep backward
        for (let i = N-2; i >= 0; i--) {
            if (!b_fixed[i]) b_ca[i] = Math.floor(Math.min(b_ca[i], b_ca[i+1] + max_step_unrounded));
        }
        return b_ca;
    };

    // Step 1e: Iterative optimisation - adjust circular SE by +-5mm to reduce Rca/Rcd restrictions
    // Priority: 1) Safety limits, 2) Speed, 3) Minimum SE (try decrease before increase)
    // Global Track Fitness Function
    const calculate_track_fitness = (test_circ_ses) => {
        let test_ca = build_ca_from_circ_ses(test_circ_ses);
        
        let penalty = 0;
        let prev_signed_ca = 0;
        
        // Soft penalty for gradient violation to guide the optimizer
        for (let i = 1; i < N; i++) {
            let step = Math.abs(test_ca[i] - test_ca[i-1]);
            if (step > max_step_unrounded + 0.5) {
                penalty += (step - max_step_unrounded) * 1000;
            }
        }
        
        for (let i = 0; i < N; i++) {
            let radius = radii[i];
            let signed_ca = test_ca[i] * (curveData[i].pro < 0 ? -1 : 1);
            if (Math.abs(curveData[i].pro) <= 0.1 && i > 0) signed_ca = test_ca[i] * (curveData[i-1].pro < 0 ? -1 : 1);
            let sign = signed_ca < 0 ? -1 : 1;
            if (signed_ca === 0) sign = (curveData[i].pro < 0 ? -1 : 1);
            
            let prev_radius = i > 0 ? radii[i-1] : Infinity;
            let prev_sign = i > 0 ? (curveData[i-1].pro < 0 ? -1 : 1) : 1;
            let delta_ca = Math.abs(signed_ca - prev_signed_ca);
            
            let v_irpwm = 300;
            if (radius !== Infinity) {
                v_irpwm = 0.2695 * Math.sqrt(radius * (Math.abs(signed_ca) + max_cd));
            }
            let safe_v = Math.min(300, v_irpwm);
            
            if (i > 0) {
                if (delta_ca > 0) {
                    let v_rca = (rca_limit * 3.6 * dist_between_stns) / delta_ca;
                    safe_v = Math.min(safe_v, v_rca);
                }
                
                let best_v_rcd = 0;
                for (let v = Math.ceil(safe_v); v >= 1; v--) {
                    let eq_i_signed = (radius === Infinity) ? 0 : ((gauge * v * v) / (127 * radius)) * sign;
                    let uncomp_i = eq_i_signed - signed_ca;
                    let eq_prev_signed = (prev_radius === Infinity) ? 0 : ((gauge * v * v) / (127 * prev_radius)) * prev_sign;
                    let uncomp_prev = eq_prev_signed - prev_signed_ca;
                    let delta_cd = Math.abs(uncomp_i - uncomp_prev);
                    let current_rcd = (delta_cd * v) / (3.6 * dist_between_stns);
                    
                    let breakdown = { v, eq_i: Math.abs(eq_i_signed), cd: Math.abs(uncomp_i), delta_cd, rcd: current_rcd };
                    if (current_rcd <= rcd_limit) { 
                        best_v_rcd = v; 
                        rcd_pass = breakdown;
                        break; 
                    } else {
                        rcd_fail = breakdown;
                    }
                }
                safe_v = Math.min(safe_v, best_v_rcd);
            }
            
            if (safe_v < vmax) {
                penalty += (vmax - safe_v);
            }
            prev_signed_ca = signed_ca;
        }
        return penalty;
    };

    let circ_ses = circulars.map(c => ideal_ca[c.start]);
    let best_penalty = calculate_track_fitness(circ_ses);

    for (let opt_iter = 0; opt_iter < 20; opt_iter++) {
        let any_improved = false;
        
        for (let k = 0; k < circulars.length; k++) {
            // Skip manually overridden circulars
            if (window.kCantOverrides) {
                let has_ov = false;
                for (let s = circulars[k].start; s <= circulars[k].end; s++) {
                    if (window.kCantOverrides.hasOwnProperty(s)) { has_ov = true; break; }
                }
                if (has_ov) continue;
            }
            
            let curr_se = circ_ses[k];
            let changed_se = curr_se;
            
            // Try DECREASING SE (preferred if it doesn't hurt fitness - pulls SE down to minimum required)
            for (let test_se = curr_se - 5; test_se >= 0; test_se -= 5) {
                let R_c = radii[circulars[k].start] || Infinity;
                let eq_max_c = R_c === Infinity ? 0 : (gauge * vmax * vmax) / (127 * R_c);
                if (eq_max_c - test_se > max_cd) break;
                
                let test_ses = circ_ses.slice(); test_ses[k] = test_se;
                let test_penalty = calculate_track_fitness(test_ses);
                
                console.log('Decrease '+k+' to '+test_se+' penalty:'+test_penalty+' best:'+best_penalty);
                if (test_penalty <= best_penalty) {
                    best_penalty = test_penalty;
                    changed_se = test_se;
                    any_improved = true;
                } else {
                    break;
                }
            }

            // If we didn't decrease it, try INCREASING SE (only accepted if strictly better for speed)
            if (changed_se === curr_se) {
                for (let test_se = curr_se + 5; test_se <= max_ca; test_se += 5) {
                    let R_c = radii[circulars[k].start] || Infinity;
                    let eq_slow_c = R_c === Infinity ? 0 : (gauge * vslow * vslow) / (127 * R_c);
                    if (test_se - eq_slow_c > max_ce) break; 
                    
                    let test_ses = circ_ses.slice(); test_ses[k] = test_se;
                    let test_penalty = calculate_track_fitness(test_ses);
                    
                    console.log('Increase '+k+' to '+test_se+' penalty:'+test_penalty+' best:'+best_penalty);
                    if (test_penalty < best_penalty) {
                        best_penalty = test_penalty;
                        changed_se = test_se;
                        any_improved = true;
                    } else {
                        break;
                    }
                }
            }
            
            circ_ses[k] = changed_se;
        }
        if (!any_improved) break;
    }

    // Apply optimised SE back to ideal_ca
    for (let k = 0; k < circulars.length; k++) {
        for (let s = circulars[k].start; s <= circulars[k].end; s++) ideal_ca[s] = circ_ses[k];
    }

    let ca = build_ca_from_circ_ses(circ_ses);
    
    // 2. Assign to output arrays
    for (let i = 0; i < N; i++) {
        target_ca[i] = ca[i];
        let sign = curveData[i].pro < 0 ? -1 : 1;
        if (Math.abs(curveData[i].pro) <= 0.1 && i > 0) {
            sign = curveData[i-1].pro < 0 ? -1 : 1;
        }
        signed_ca_arr[i] = target_ca[i] * sign;
    }

    
    } catch(e) {
        tbody.innerHTML = '<tr><td colspan="13" style="color:red;padding:20px;text-align:center"><b>Kinematics Error:</b> ' + e.message + '<br><small>' + (e.stack || '') + '</small></td></tr>';
        return;
    }

    // 3. Calculate Final Output Metrics (Using the optimized target_ca)
    let html = '';
    let prev_signed_ca = 0;
    
    for (let i = 0; i < N; i++) {
        const r = curveData[i];
        let radius = radii[i];
        let eq_cant_vmax = eq_vmax_arr[i];
        let eq_cant_vslow = eq_vslow_arr[i];
        let ca = target_ca[i];
        let signed_ca = signed_ca_arr[i];
        let sign = Math.sign(curveData[i].pro || 1);
        let prev_radius = i > 0 ? radii[i-1] : Infinity;
        let prev_sign = i > 0 ? Math.sign(curveData[i-1].pro || 1) : 1;
        let delta_ca = Math.abs(signed_ca - prev_signed_ca);
        
        let theoretical_max = 300; 
        
        // 1. IRPWM Formula for Safe Speed based on Cant & Cant Deficiency: V = 0.2695 * sqrt(R * (Ca + Cd_max))
        let v_irpwm = theoretical_max;
        if (radius !== Infinity) {
            v_irpwm = 0.2695 * Math.sqrt(radius * (Math.abs(signed_ca) + max_cd));
        }
        
        let safe_v = Math.min(theoretical_max, v_irpwm);
        let safe_v_limit_reason = "Cd";
        let best_v_cd = v_irpwm;
        let v_rca = theoretical_max;
        let v_rcd = theoretical_max;

        if (i > 0) {
            if (delta_ca > 0) {
                v_rca = (rca_limit * 3.6 * dist_between_stns) / delta_ca;
                if (v_rca < safe_v) {
                    safe_v = v_rca;
                    safe_v_limit_reason = "Rca";
                }
            }
            let best_v_rcd = 0;
            let breakdown_pass = null;
            let breakdown_fail = null;
            for (let v = Math.ceil(safe_v); v >= 1; v--) {
                let eq_i_signed = (radius === Infinity) ? 0 : ((gauge * v * v) / (127 * radius)) * sign;
                let uncomp_i = eq_i_signed - signed_ca;
                let eq_prev_signed = (prev_radius === Infinity) ? 0 : ((gauge * v * v) / (127 * prev_radius)) * prev_sign;
                let uncomp_prev = eq_prev_signed - prev_signed_ca;
                let delta_cd = Math.abs(uncomp_i - uncomp_prev);
                let current_rcd = (delta_cd * v) / (3.6 * dist_between_stns);
                
                let breakdown = { v, eq_i: Math.abs(eq_i_signed), cd: Math.abs(uncomp_i), delta_cd, rcd: current_rcd };
                if (current_rcd <= rcd_limit) { 
                    best_v_rcd = v; 
                    breakdown_pass = breakdown;
                    break; 
                } else {
                    breakdown_fail = breakdown; // Will hold the last failure before passing
                }
            }
            v_rcd = best_v_rcd;
            if (v_rcd < safe_v) {
                safe_v = v_rcd;
                safe_v_limit_reason = "Rcd";
                r.rcd_fail = breakdown_fail;
                r.rcd_pass = breakdown_pass;
            }
        }
        
        // 4. Resolve Actual Metrics at the Final Safe Speed
        let actual_speed = Math.min(vmax, safe_v);
        
        let eq_actual_signed = (radius === Infinity) ? 0 : ((gauge * actual_speed * actual_speed) / (127 * radius)) * sign;
        let uncomp_final = eq_actual_signed - signed_ca;
        // Cant Excess uses SLOW train equilibrium cant (cant is excessive if slow train tends to slip inward)
        let eq_slow_signed = (radius === Infinity) ? 0 : ((gauge * vslow * vslow) / (127 * radius)) * sign;
        let uncomp_slow = signed_ca - eq_slow_signed;
        
        let cd = 0;
        let ce = 0;
        // Cant Deficiency: actual cant < equilibrium (fast train)
        if (eq_actual_signed > 0) {
            cd = Math.max(0, uncomp_final);
        } else if (eq_actual_signed < 0) {
            cd = Math.max(0, -uncomp_final);
        } else {
            cd = Math.abs(uncomp_final);
        }
        // Cant Excess: actual cant > equilibrium (slow train)
        ce = Math.max(0, uncomp_slow);
        
        let rca = 0;
        let rcd = 0;
        let delta_cd_final = 0;
        let cant_grad_val = Infinity;
        
        if (i > 0) {
            if (delta_ca > 0) {
                cant_grad_val = (dist_between_stns * 1000) / delta_ca;
            }
            rca = (delta_ca * actual_speed) / (3.6 * dist_between_stns);
            
            let eq_prev_signed = (prev_radius === Infinity) ? 0 : ((gauge * actual_speed * actual_speed) / (127 * prev_radius)) * prev_sign;
            let uncomp_prev_final = eq_prev_signed - prev_signed_ca;
            delta_cd_final = Math.abs(uncomp_final - uncomp_prev_final);
            rcd = (delta_cd_final * actual_speed) / (3.6 * dist_between_stns);
        }
        
        prev_signed_ca = signed_ca;
        
        let is_restricted = safe_v < vmax;
        // Tooltip strings for each calculated column
        let tip_radius_f = 'R = (125 \u00d7 c\u00b2) / v'; let tip_radius_c = radius === Infinity ? 'Straight track' : `R = (125 \u00d7 ${chord}\u00b2) / ${Math.abs(curveData[i].pro)}`; let tip_radius_r = radius === Infinity ? '\u221e' : fmt(radius) + ' m';
        let tip_eq_vmax_f = 'Eq(Vmax) = (G × V²) / (127 × R)'; let tip_eq_vmax_c = radius === Infinity ? 'Straight Track' : `(${gauge} × ${vmax}²) / (127 × ${Math.round(radius)})`; let tip_eq_vmax_r = radius === Infinity ? '0 mm' : fmt(eq_cant_vmax) + ' mm';
        let tip_eq_vslow_f = 'Eq(Vslow) = (G × V²) / (127 × R)'; let tip_eq_vslow_c = radius === Infinity ? 'Straight Track' : `(${gauge} × ${vslow}²) / (127 × ${Math.round(radius)})`; let tip_eq_vslow_r = radius === Infinity ? '0 mm' : fmt(eq_cant_vslow) + ' mm';
        let tip_cd_f = 'Cd = |Eq(Vmax) - SE|'; let tip_cd_c = radius === Infinity ? 'Straight Track' : `|${fmt(eq_cant_vmax)} - ${ca}|`; let tip_cd_r = radius === Infinity ? '0 mm' : fmt(cd) + ' mm';
        let tip_ce_f = 'Cex = SE - Eq(Vslow)'; let tip_ce_c = radius === Infinity ? 'Straight Track' : `${ca} - ${fmt(eq_cant_vslow)}`; let tip_ce_r = radius === Infinity ? '0 mm' : fmt(ce) + ' mm';
        let tip_grad_f = 'Cant Grad = 1 : (L × 1000 / ΔCant)'; let tip_grad_c = (i === 0 || delta_ca === 0) ? 'No cant change' : `1 : (${dist_between_stns} × 1000 / ${Math.round(delta_ca)})`; let tip_grad_r = (i === 0 || delta_ca === 0) ? '-' : '1 : ' + Math.round(cant_grad_val);
        let tip_rca_f = 'Rca = (ΔCant × V) / (3.6 × L)'; let tip_rca_c = (i === 0 || delta_ca === 0) ? 'No cant change' : `(${Math.round(delta_ca)} × ${actual_speed}) / (3.6 × ${dist_between_stns})`; let tip_rca_r = (i === 0 || delta_ca === 0) ? '0 mm/s' : fmt(rca) + ' mm/s';
        let tip_rcd_f = 'Rcd = (ΔCd × V) / (3.6 × L)'; let tip_rcd_c = (i === 0) ? 'First station' : `(${fmt(typeof delta_cd_final !== 'undefined' ? delta_cd_final : 0)} × ${actual_speed}) / (3.6 × ${dist_between_stns})`; let tip_rcd_r = (i === 0) ? '0 mm/s' : fmt(rcd) + ' mm/s';
        let tip_safe_f = '';
        let tip_safe_c = '';
        let tip_safe_r = (safe_v === theoretical_max ? "300.00" : safe_v.toFixed(2)) + ' km/h';

        if (radius !== Infinity) {
            tip_safe_f = 'IRPWM: V = 0.2695 \u00d7 \u221a(R \u00d7 (Ca + Cd_max))';
            tip_safe_c = `V = 0.2695 \u00d7 \u221a(${Math.round(radius)} \u00d7 (${Math.abs(signed_ca)} + ${max_cd})) = ${v_irpwm.toFixed(2)} km/h`;
        } else {
            tip_safe_f = 'Straight Track';
            tip_safe_c = 'No restriction';
        }

        if (safe_v_limit_reason === "Rcd") {
            tip_safe_f += '<br/>Rcd Limit (Exact dynamic calculation)';
            tip_safe_c += `<br/><br/><strong>Rcd Restriction:</strong><br/>`;
            if (r.rcd_fail) {
                tip_safe_c += `\u274C Try V = ${r.rcd_fail.v} km/h:<br/>`;
                tip_safe_c += `&nbsp;&nbsp;Eq Cant = ${fmt(r.rcd_fail.eq_i)} mm<br/>`;
                tip_safe_c += `&nbsp;&nbsp;Cd = |${fmt(r.rcd_fail.eq_i)} - ${ca}| = ${fmt(r.rcd_fail.cd)} mm<br/>`;
                tip_safe_c += `&nbsp;&nbsp;\u0394Cd = ${fmt(r.rcd_fail.delta_cd)} mm<br/>`;
                tip_safe_c += `&nbsp;&nbsp;Rcd = (${fmt(r.rcd_fail.delta_cd)} \u00d7 ${r.rcd_fail.v}) / (3.6 \u00d7 ${dist_between_stns}) = ${fmt(r.rcd_fail.rcd)} (> ${rcd_limit})<br/>`;
            }
            if (r.rcd_pass) {
                tip_safe_c += `\u2705 Try V = ${r.rcd_pass.v} km/h:<br/>`;
                tip_safe_c += `&nbsp;&nbsp;Eq Cant = ${fmt(r.rcd_pass.eq_i)} mm<br/>`;
                tip_safe_c += `&nbsp;&nbsp;Cd = |${fmt(r.rcd_pass.eq_i)} - ${ca}| = ${fmt(r.rcd_pass.cd)} mm<br/>`;
                tip_safe_c += `&nbsp;&nbsp;\u0394Cd = ${fmt(r.rcd_pass.delta_cd)} mm<br/>`;
                tip_safe_c += `&nbsp;&nbsp;Rcd = (${fmt(r.rcd_pass.delta_cd)} \u00d7 ${r.rcd_pass.v}) / (3.6 \u00d7 ${dist_between_stns}) = ${fmt(r.rcd_pass.rcd)} (\u2264 ${rcd_limit})`;
            }
        } else if (safe_v_limit_reason === "Rca") {
            tip_safe_f += '<br/>Rca Limit: V = (Rca_limit \u00d7 3.6 \u00d7 L) / \u0394Cant';
            tip_safe_c += `<br/><br/><strong>Rca Restriction:</strong><br/>V = (${rca_limit} \u00d7 3.6 \u00d7 ${dist_between_stns}) / ${Math.abs(delta_ca)}`;
        } else if (safe_v_limit_reason === "Cd" && safe_v < vmax) {
            tip_safe_f += '<br/>Cant Deficiency Limit Reached';
            tip_safe_c += `<br/><br/><strong>Cd Restriction:</strong><br/>Restricted by Cd limit of ${max_cd} mm`;
        }
        let statusHtml = is_restricted 
            ? `<span style="color: #ef4444;" title="Restricted Speed"><i class="fa-solid fa-triangle-exclamation"></i> Speed Restricted</span>`
            : '<span style="color: #10b981;"><i class="fa-solid fa-check"></i> OK</span>';
            
        html += `
            <tr style="${is_restricted ? 'background: rgba(245, 158, 11, 0.1);' : ''}">
                <td>${r.stn}</td>
                <td>${fmt(r.pro)}</td>
                <td class="k-tip" data-ktitle="Radius (m)" data-kformula="${tip_radius_f}" data-kcalc="${tip_radius_c}" data-kresult="${tip_radius_r}">${fmt(radius)}</td>
                <td class="k-tip" data-ktitle="Eq. Cant at Vmax" data-kformula="${tip_eq_vmax_f}" data-kcalc="${tip_eq_vmax_c}" data-kresult="${tip_eq_vmax_r}">${fmt(eq_cant_vmax)}</td>
                <td class="k-tip" data-ktitle="Eq. Cant at Vslow" data-kformula="${tip_eq_vslow_f}" data-kcalc="${tip_eq_vslow_c}" data-kresult="${tip_eq_vslow_r}">${fmt(eq_cant_vslow)}</td>
                <td class="k-cant-cell" data-stn-idx="${i}" data-ktitle="Proposed SE (Cant)" data-kformula="Optimizer: max cant within 1:${cant_grad_limit} gradient limit that maximises safe speed up to Vmax" data-kcalc="Circular: next 5mm above min required. Transition: linear interpolation." data-kresult="${ca} mm" style="padding: 2px 4px;">
                    <div style="display:flex;align-items:center;gap:3px;justify-content:center;">
                        <div style="display:flex;flex-direction:column;gap:1px;">
                            <button class="k-cant-btn" data-idx="${i}" data-delta="5" title="+5mm" style="font-size:9px;padding:0 3px;line-height:1.4;background:rgba(99,179,237,0.15);border:1px solid rgba(99,179,237,0.3);color:#93c5fd;border-radius:3px;cursor:pointer;">+5</button>
                            <button class="k-cant-btn" data-idx="${i}" data-delta="-5" title="-5mm" style="font-size:9px;padding:0 3px;line-height:1.4;background:rgba(99,179,237,0.15);border:1px solid rgba(99,179,237,0.3);color:#93c5fd;border-radius:3px;cursor:pointer;">-5</button>
                        </div>
                        <span class="k-cant-val" data-idx="${i}" style="color:${window.kCantOverrides && window.kCantOverrides.hasOwnProperty(i)?'#fbbf24':'#3b82f6'};font-weight:bold;min-width:28px;text-align:center;cursor:pointer;" title="Click to edit">${ca}</span>
                        <div style="display:flex;flex-direction:column;gap:1px;">
                            <button class="k-cant-btn" data-idx="${i}" data-delta="1" title="+1mm" style="font-size:9px;padding:0 3px;line-height:1.4;background:rgba(99,179,237,0.1);border:1px solid rgba(99,179,237,0.2);color:#64748b;border-radius:3px;cursor:pointer;">+1</button>
                            <button class="k-cant-btn" data-idx="${i}" data-delta="-1" title="-1mm" style="font-size:9px;padding:0 3px;line-height:1.4;background:rgba(99,179,237,0.1);border:1px solid rgba(99,179,237,0.2);color:#64748b;border-radius:3px;cursor:pointer;">-1</button>
                        </div>
                        ${window.kCantOverrides && window.kCantOverrides.hasOwnProperty(i) ? '<button class="k-cant-reset" data-idx="'+i+'" title="Reset to auto" style="font-size:9px;padding:0 2px;line-height:1.4;background:rgba(239,68,68,0.15);border:1px solid rgba(239,68,68,0.3);color:#f87171;border-radius:3px;cursor:pointer;">✕</button>' : ''}
                    </div>
                </td>
                <td class="k-tip" data-ktitle="Cant Deficiency (Cd)" data-kformula="${tip_cd_f}" data-kcalc="${tip_cd_c}" data-kresult="${tip_cd_r}">${fmt(cd)}</td>
                <td class="k-tip" data-ktitle="Cant Excess (Cex)" data-kformula="${tip_ce_f}" data-kcalc="${tip_ce_c}" data-kresult="${tip_ce_r}">${fmt(ce)}</td>
                <td class="k-tip" data-ktitle="Cant Gradient" data-kformula="${tip_grad_f}" data-kcalc="${tip_grad_c}" data-kresult="${tip_grad_r}">${cant_grad_val === Infinity ? '-' : '1:' + Math.round(cant_grad_val)}</td>
                <td class="k-tip" data-ktitle="Rate of Change of Cant (Rca)" data-kformula="${tip_rca_f}" data-kcalc="${tip_rca_c}" data-kresult="${tip_rca_r}">${fmt(rca)}</td>
                <td class="k-tip" data-ktitle="Rate of Change of Cant Deficiency (Rcd)" data-kformula="${tip_rcd_f}" data-kcalc="${tip_rcd_c}" data-kresult="${tip_rcd_r}">${fmt(rcd)}</td>
                <td class="k-tip" style="${is_restricted ? 'color: #ef4444; font-weight: bold;' : 'color: #10b981; font-weight: bold;'}" data-ktitle="Safe Speed" data-kformula="${tip_safe_f}" data-kcalc="${tip_safe_c}" data-kresult="${tip_safe_r}">${safe_v === theoretical_max ? "300.00" : safe_v.toFixed(2)}</td>
                <td>${statusHtml}</td>
            </tr>
        `;
    }
    
    tbody.innerHTML = html;
    window.globalProposedSE = signed_ca_arr;
}
// Redesign button listener
const btnRedesignCant = document.getElementById('btn-redesign-cant');
if (btnRedesignCant) {
    btnRedesignCant.addEventListener('click', () => {
        if (typeof renderKinematics === 'function' && curveData.length > 0) {
            renderKinematics();
        }
    });


// ── Kinematics Manual Cant Override Logic ─────────────────────────────────
(function() {
    const kTable = document.getElementById('kinematics-table');
    const resetBtn = document.getElementById('btn-reset-cant-overrides');

    function updateResetBtnVisibility() {
        if (!resetBtn) return;
        const hasOverrides = Object.keys(window.kCantOverrides).length > 0;
        resetBtn.style.display = hasOverrides ? 'block' : 'none';
    }

    function applyOverrideAndRefresh(idx, newVal) {
        window.kCantOverrides[idx] = newVal;
        updateResetBtnVisibility();
        if (typeof renderKinematics === 'function') renderKinematics();
    }

    if (kTable) {
        kTable.addEventListener('click', function(e) {
            // Reset single row
            const resetOne = e.target.closest('.k-cant-reset');
            if (resetOne) {
                const idx = parseInt(resetOne.getAttribute('data-idx'));
                delete window.kCantOverrides[idx];
                updateResetBtnVisibility();
                if (typeof renderKinematics === 'function') renderKinematics();
                return;
            }

            // Click on +/- buttons
            const btnInc = e.target.closest('.k-cant-btn');
            if (btnInc) {
                const idx = parseInt(btnInc.getAttribute('data-idx'));
                const delta = parseInt(btnInc.getAttribute('data-delta'));
                
                const row = kTable.querySelectorAll('tbody tr')[idx];
                const versineCell = row ? row.cells[1] : null;
                const versine = versineCell ? parseFloat(versineCell.textContent) : 0;
                const sign = versine < 0 ? -1 : 1;
                
                const currentOverride = window.kCantOverrides[idx];
                let currentVal = 0;
                if (currentOverride !== undefined) {
                    currentVal = Math.abs(currentOverride);
                } else {
                    const span = row.querySelector('.k-cant-val');
                    currentVal = span ? parseInt(span.textContent) || 0 : 0;
                }
                
                let newVal = Math.max(0, Math.min(185, currentVal + delta));
                applyOverrideAndRefresh(idx, newVal * sign);
                return;
            }

            // Click on value span to enter edit mode with spinner arrows
            const valSpan = e.target.closest('.k-cant-val');
            if (valSpan) {
                const idx = parseInt(valSpan.getAttribute('data-idx'));
                const current = parseInt(valSpan.textContent) || 0;
                const input = document.createElement('input');
                input.type = 'number';
                input.value = current;
                input.min = '0';
                input.max = '185';
                input.style.cssText = 'width:55px;font-size:12px;font-weight:bold;text-align:center;background:rgba(15,23,42,0.95);border:1.5px solid #3b82f6;color:#fff;border-radius:4px;padding:2px 4px;outline:none;';
                valSpan.replaceWith(input);
                input.focus();
                input.select();

                let committed = false;
                function commit() {
                    if (committed) return;
                    committed = true;
                    let newVal = Math.max(0, Math.min(185, parseInt(input.value) || 0));
                    const row = kTable.querySelectorAll('tbody tr')[idx];
                    const versineCell = row ? row.cells[1] : null;
                    const versine = versineCell ? parseFloat(versineCell.textContent) : 0;
                    const sign = versine < 0 ? -1 : 1;
                    applyOverrideAndRefresh(idx, newVal * sign);
                }

                input.addEventListener('change', commit);
                input.addEventListener('blur', commit);
                input.addEventListener('keydown', function(ev) {
                    if (ev.key === 'Enter') { commit(); ev.preventDefault(); }
                    if (ev.key === 'Escape') {
                        committed = true;
                        if (typeof renderKinematics === 'function') renderKinematics();
                    }
                });
            }
        });
    }

    // Global Reset button
    if (resetBtn) {
        resetBtn.addEventListener('click', function() {
            window.kCantOverrides = {};
            updateResetBtnVisibility();
            if (typeof renderKinematics === 'function') renderKinematics();
        });
    }

    updateResetBtnVisibility();
})();

}

// Attach kinematics update to main recalculate cycle
const oldRenderTable = renderTable;
renderTable = function() {
    oldRenderTable();
    if (typeof renderKinematics === 'function') {
        renderKinematics();
    }
};

const btnExportKinematics = document.getElementById('btn-export-kinematics');
if (btnExportKinematics) {
    btnExportKinematics.addEventListener('click', async () => {
        if (!curveData || curveData.length === 0) return;
        
        const tbody = document.querySelector('#kinematics-table tbody');
        if (!tbody) return;
        
        let exportData = [];
        const rows = tbody.querySelectorAll('tr');
        rows.forEach(row => {
            if (row.classList.contains('empty-state')) return;
            let rowData = {};
            const cols = row.querySelectorAll('td');
            if (cols.length >= 13) {
                rowData.stn = cols[0].innerText;
                rowData.versine = cols[1].innerText;
                rowData.radius = cols[2].innerText;
                rowData.eqVmax = cols[3].innerText;
                rowData.eqVslow = cols[4].innerText;
                const span = cols[5].querySelector('.k-cant-val');
                rowData.proposedCant = span ? span.innerText : cols[5].innerText;
                rowData.cantDef = cols[6].innerText;
                rowData.cantExc = cols[7].innerText;
                rowData.cantGrad = cols[8].innerText;
                rowData.rca = cols[9].innerText;
                rowData.rcd = cols[10].innerText;
                rowData.safeSpeed = cols[11].innerText;
                rowData.status = cols[12].innerText.includes('OK') ? 'OK' : (cols[12].innerText.includes('Speed Restricted') ? 'Speed Restricted' : 'Error');
                exportData.push(rowData);
            }
        });
        
        if (exportData.length > 0) {
            if (window.electronAPI && window.electronAPI.exportKinematicsExcel) {
                const response = await window.electronAPI.exportKinematicsExcel(exportData);
                if (response && response.success) {
                    showToast("Kinematics Excel exported successfully.");
                } else if (response && !response.canceled) {
                    showStatus(`Export failed: ${response.error}`, "error");
                }
            } else {
                showStatus("Export failed: Kinematics Excel API not available", "error");
            }
        }
    });
}