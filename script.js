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

// DOM Elements
const tabTable = document.getElementById('tab-table');
const tabCharts = document.getElementById('tab-charts');
const tabLayout = document.getElementById('tab-layout');
const tabTamping = document.getElementById('tab-tamping');
const contentTable = document.getElementById('content-table');
const contentCharts = document.getElementById('content-charts');
const contentLayout = document.getElementById('content-layout');
const contentTamping = document.getElementById('content-tamping');

const btnGenerate = document.getElementById('btn-generate-table');
const btnDownloadTemplate = document.getElementById('btn-download-template');
const btnImportExcelHeader = document.getElementById('btn-import-excel');
const btnExportExcel = document.getElementById('btn-export-excel');
const btnClear = document.getElementById('btn-clear');
const btnOptimize = document.getElementById('btn-optimize');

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
tabTable.addEventListener('click', () => {
    tabTable.classList.add('active');
    tabCharts.classList.remove('active');
    tabLayout.classList.remove('active');
    if (tabTamping) tabTamping.classList.remove('active');
    contentTable.classList.add('active');
    contentCharts.classList.remove('active');
    contentLayout.classList.remove('active');
    if (tabTamping) tabTamping.classList.remove('active');
    if (contentTamping) contentTamping.classList.remove('active');
});

tabCharts.addEventListener('click', () => {
    tabCharts.classList.add('active');
    tabTable.classList.remove('active');
    tabLayout.classList.remove('active');
    if (tabTamping) tabTamping.classList.remove('active');
    contentCharts.classList.add('active');
    contentTable.classList.remove('active');
    contentLayout.classList.remove('active');
    if (tabTamping) tabTamping.classList.remove('active');
    if (contentTamping) contentTamping.classList.remove('active');
    
    // Resize/render charts to fit the container
    if (chartVersines) chartVersines.resize();
    if (chartSlews) chartSlews.resize();
});


if (tabTamping) {
    tabTamping.addEventListener('click', () => {
        tabTamping.classList.add('active');
        tabTable.classList.remove('active');
        tabCharts.classList.remove('active');
        tabLayout.classList.remove('active');
        
        contentTamping.classList.add('active');
        contentTable.classList.remove('active');
        contentCharts.classList.remove('active');
        contentLayout.classList.remove('active');
        
        if (curveData.length > 0) {
            if (typeof generateTampingData === 'function') generateTampingData();
        }
    });
}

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


tabLayout.addEventListener('click', () => {
    tabLayout.classList.add('active');
    tabTable.classList.remove('active');
    tabCharts.classList.remove('active');
    if (tabTamping) tabTamping.classList.remove('active');
    contentLayout.classList.add('active');
    contentTable.classList.remove('active');
    contentCharts.classList.remove('active');
    if (contentTamping) contentTamping.classList.remove('active');
    
    // Regenerate layout data and reset view
    layoutData = calculateLayoutData();
    if (typeof syncCurveFlipped === 'function') syncCurveFlipped();
    resetLayoutView();
});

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
                    tension: 0.3,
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
                    tension: 0.3,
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
                    tension: 0.3,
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
        
        recalculate();
        renderTable();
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

// Clear Data
btnClear.addEventListener('click', () => {
    curveData = [];
    tableBody.innerHTML = `<tr><td colspan="9" class="empty-state">No stations generated. Click "Browse & Import Excel" or "Generate Station Grid" to begin.</td></tr>`;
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
    
    optStatus.classList.add('hidden');
    if (tableFoot) tableFoot.classList.add('hidden');
    
    // Clear Curve layout
    layoutData = { existing: [], proposed: [] };
    drawLayout();
    
    // Clear Tamping machine data
    tampingData = [];
    if (typeof renderTampingTable === 'function') renderTampingTable();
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
        //   Because for theta=0 (going east): (-sin(0), cos(0)) = (0, +1) = downward = RIGHT ✓
        //
        // local_perp = dot(displacement, right_perp_vector)
        //   > 0 => proposed displaced to the RIGHT of track => perpP > perpE (lower on canvas) ✓
        //   < 0 => proposed displaced to the LEFT  of track => perpP < perpE (higher on canvas) ✓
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

    // Create interpolators using index-based X-axis
    const interpExgV = getLinearInterpolation(xAxis, exgV);
    const interpProV = getLinearInterpolation(xAxis, proV);
    const interpSlew = getCubicSplineInterpolation(xAxis, slews_raw);
    
    tampingData = [];
    
    for (let i = 0; i < n - 1; i++) {
        // Add standard station
        const stn_exg = exgV[i];
        const stn_math_slew = slews_raw[i];
        
        tampingData.push({
            stn: curveData[i].stn,
            exg: formatVal(stn_exg),
            pro: formatVal(proV[i]),
            tamping: formatVal(proV[i] * versineConstant),
            slewNum: stn_math_slew,
            isStandard: true
        });
        
        // Add 2 intermediate stations (at 1/3 and 2/3 between indices i and i+1)
        for (let j = 1; j <= 2; j++) {
            const xi = i + j / 3.0;
            const iexg = interpExgV(xi);
            const ipro = interpProV(xi);
            const imath_slew = interpSlew(xi);
            
            tampingData.push({
                stn: "",
                exg: formatVal(iexg),
                pro: formatVal(ipro),
                tamping: formatVal(ipro * versineConstant),
                slewNum: imath_slew,
                isStandard: false
            });
        }
    }
    
    // Add the very last standard station
    const lastIdx = n - 1;
    const last_exg = exgV[lastIdx];
    const last_math_slew = slews_raw[lastIdx];
    tampingData.push({
        stn: curveData[lastIdx].stn,
        exg: formatVal(last_exg),
        pro: formatVal(proV[lastIdx]),
        tamping: formatVal(proV[lastIdx] * versineConstant),
        slewNum: last_math_slew,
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
            <td style="text-align: center; color: #c084fc;">${row.tamping}</td>
            <td style="text-align: center; color: ${slewColor}; white-space: nowrap;">${slewDisplay}</td>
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

