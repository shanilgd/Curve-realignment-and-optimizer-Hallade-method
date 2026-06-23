window.addEventListener('error', function(e) { window.electronAPI.logError(e.message + ' at ' + e.filename + ':' + e.lineno); });
// Global data structure
let curveData = [];

// Chart instances
let chartVersines = null;
let chartSlews = null;

// DOM Elements
const tabTable = document.getElementById('tab-table');
const tabCharts = document.getElementById('tab-charts');
const contentTable = document.getElementById('content-table');
const contentCharts = document.getElementById('content-charts');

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
    contentTable.classList.add('active');
    contentCharts.classList.remove('active');
});

tabCharts.addEventListener('click', () => {
    tabCharts.classList.add('active');
    tabTable.classList.remove('active');
    contentCharts.classList.add('active');
    contentTable.classList.remove('active');
    
    // Resize/render charts to fit the container
    if (chartVersines) chartVersines.resize();
    if (chartSlews) chartSlews.resize();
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
    
    const result = await window.electronAPI.writeExcelData(path, curveData);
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
        document.getElementById('stat-smoothness').textContent = response.smoothness !== undefined ? response.smoothness.toFixed(2) : "N/A";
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
});

// Slew Math Recalculation (Exactly matches Excel)
function getSlewDirection(slew, exg) {
    if (Math.abs(slew) < 0.05) return "";
    const isRH = (exg >= 0);
    if (slew < 0) {
        return isRH ? "R" : "L";
    } else {
        return isRH ? "L" : "R";
    }
}

function formatVal(val) {
    if (val === undefined || val === null || isNaN(val)) return "";
    if (Math.abs(val - Math.round(val)) < 0.01) {
        return Math.round(val).toString();
    }
    return parseFloat(val.toFixed(2)).toString();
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
        
        // Flip sign for Left Hand curve stations to make Negative = Inward, Positive = Outward
        if (row.exg < 0) {
            row.rawSlew = -row.rawSlew;
            row.linCorr = -row.linCorr;
            row.corrSlew = -row.corrSlew;
        }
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
    
    let smoothVal = 0;
    let count = 0;
    for (let i = 2; i < N; i++) {
        const diff2 = curveData[i].pro - 2 * curveData[i-1].pro + curveData[i-2].pro;
        smoothVal += diff2 * diff2;
        count++;
    }
    const avgSmoothness = count > 0 ? (smoothVal / count) : 0;
    const smoothnessEl = document.getElementById('stat-smoothness');
    if (smoothnessEl) smoothnessEl.textContent = avgSmoothness.toFixed(2);
}

// Render Table rows
function renderTable() {
    if (curveData.length === 0) return;
    
    tableBody.innerHTML = '';
    if (tableFoot) tableFoot.classList.remove('hidden');
    
    curveData.forEach((row, idx) => {
        const tr = document.createElement('tr');
        
        // Color class for corrected slew
        let slewClass = 'slew-zero';
        if (row.corrSlew > 0.05) slewClass = 'slew-positive';
        else if (row.corrSlew < -0.05) slewClass = 'slew-negative';
        
        const rawSlewDir = getSlewDirection(row.rawSlew, row.exg);
        const rawSlewText = row.rawSlew.toFixed(0) + (rawSlewDir ? ` (${rawSlewDir})` : "");
        const corrSlewDir = getSlewDirection(row.corrSlew, row.exg);
        const corrSlewText = row.corrSlew.toFixed(0) + (corrSlewDir ? ` (${corrSlewDir})` : "");
        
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
            curveData[idx].exg = parseFloat(e.target.value) || 0;
            recalculate();
            updateRowValues(idx);
            updateCharts();
        });
    });
    
    document.querySelectorAll('.cell-pro').forEach(input => {
        input.addEventListener('change', (e) => {
            const idx = parseInt(e.target.dataset.idx);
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
        
        let slewClass = 'slew-zero';
        if (row.corrSlew > 0.05) slewClass = 'slew-positive';
        else if (row.corrSlew < -0.05) slewClass = 'slew-negative';
        
        const rawSlewDir = getSlewDirection(row.rawSlew, row.exg);
        const rawSlewText = row.rawSlew.toFixed(0) + (rawSlewDir ? ` (${rawSlewDir})` : "");
        const corrSlewDir = getSlewDirection(row.corrSlew, row.exg);
        const corrSlewText = row.corrSlew.toFixed(0) + (corrSlewDir ? ` (${corrSlewDir})` : "");
        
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
            formula = 'F = Prev Second Sum + First Sum (E)';
            const prevF = idx === 0 ? 0 : curveData[idx-1].secondSum;
            calc = `F = ${prevF.toFixed(2)} + ${row.firstSum.toFixed(2)}`;
            result = row.secondSum.toFixed(2);
        } else if (col === 'G') {
            title = 'Raw Slew (G)';
            const isLH = (row.exg < 0);
            formula = isLH ? 'G = 2 &times; Second Sum (F) (LH Curve - Sign Flipped)' : 'G = -2 &times; Second Sum (F) (RH Curve)';
            calc = isLH ? `G = 2 &times; ${row.secondSum.toFixed(2)}` : `G = -2 &times; ${row.secondSum.toFixed(2)}`;
            const rawSlewDir = getSlewDirection(row.rawSlew, row.exg);
            result = row.rawSlew.toFixed(0) + (rawSlewDir ? ` (${rawSlewDir})` : "");
        } else if (col === 'H') {
            title = 'Linear Correction (H)';
            const isLH = (row.exg < 0);
            formula = isLH ? 'H = - (Final Raw Slew &times; (Current Index / Total Intervals)) (LH Curve)' : 'H = Final Raw Slew &times; (Current Index / Total Intervals) (RH Curve)';
            const finalRaw = curveData[N-1].rawSlew;
            const lastIsLH = (curveData[N-1].exg < 0);
            const needsFlip = (isLH !== lastIsLH);
            calc = needsFlip ? `H = - (${finalRaw.toFixed(0)} &times; (${idx} / ${N-1}))` : `H = ${finalRaw.toFixed(0)} &times; (${idx} / ${N-1})`;
            result = row.linCorr.toFixed(0) + ' mm';
        } else if (col === 'I') {
            title = 'Corrected Slew (I)';
            formula = 'I = Raw Slew (G) - Linear Correction (H)';
            calc = `I = ${row.rawSlew.toFixed(0)} - ${row.linCorr.toFixed(0)}`;
            const corrSlewDir = getSlewDirection(row.corrSlew, row.exg);
            result = row.corrSlew.toFixed(0) + (corrSlewDir ? ` (${corrSlewDir})` : "") + ' mm';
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
    statMaxSlew.addEventListener('mouseenter', () => {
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
            <h4><i class="fa-solid fa-location-dot"></i> Max Slew Stations</h4>
            <div class="tooltip-value">${roundedMax} <span>mm (max)</span></div>
            <div class="station-list">
                ${stationListHtml}
            </div>
        `;
        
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
    
    statMaxSlew.addEventListener('mouseleave', () => {
        slewTooltip.classList.remove('visible');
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
