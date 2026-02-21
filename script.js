/**
 * script.js
 * ─────────────────────────────────────────────────────
 * Main application orchestrator for HydroScanner.
 * SPA router · CameraScanner · PlantModelLoader · UI
 * ─────────────────────────────────────────────────────
 */

'use strict';

/* ═══ App state ═════════════════════════════════════ */
let plantDB = null;   // loaded from plantData.json
let scanner = null;   // CameraScanner instance
let threePanel = null;   // PlantModelLoader instance
let currentKey = null;   // currently displayed plant key
let isScanning = false;

/* ═══ DOM refs ══════════════════════════════════════ */
const $ = id => document.getElementById(id);

/* ═══════════════════════════════════════════════════
   1. Bootstrap
══════════════════════════════════════════════════ */
document.addEventListener('DOMContentLoaded', async () => {
    /* load plant data */
    plantDB = await loadPlantDB();
    /* bind navigation */
    bindNav();
    /* show home */
    showPage('home');
});

/* ─── Load JSON ─── */
async function loadPlantDB() {
    try {
        const r = await fetch('./plantData.json');
        return r.json();
    } catch (e) {
        console.error('[HydroScanner] Failed to load plantData.json', e);
        return { plants: {}, scannerLabels: [] };
    }
}

/* ═══════════════════════════════════════════════════
   2. SPA Router
══════════════════════════════════════════════════ */
function showPage(id) {
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    const page = document.getElementById(`page-${id}`);
    if (page) page.classList.add('active');
}

function bindNav() {
    /* Home CTA */
    const btnStart = $('btn-start');
    const btnInstr = $('btn-instructions');
    const btnBack = $('btn-back');

    if (btnStart) btnStart.addEventListener('click', startScanner);
    if (btnInstr) btnInstr.addEventListener('click', openInstructions);
    if (btnBack) btnBack.addEventListener('click', stopScanner);

    /* Close modal */
    const modalClose = $('modal-close');
    const modalBd = $('modal-backdrop');
    if (modalClose) modalClose.addEventListener('click', closeInstructions);
    if (modalBd) modalBd.addEventListener('click', e => { if (e.target === modalBd) closeInstructions(); });
}

/* ═══════════════════════════════════════════════════
   3. Scanner lifecycle
══════════════════════════════════════════════════ */
async function startScanner() {
    showPage('scanner');

    /* init Three.js panel (do this first — canvas must be in DOM) */
    if (!threePanel) {
        threePanel = new PlantModelLoader('threeCanvas');
    }

    /* show loading overlay */
    setLoadingState(true, 'Loading AI model…');

    /* init camera scanner */
    scanner = new CameraScanner({
        videoEl: $('videoEl'),
        canvasEl: $('canvasEl'),
        onStatusChange: handleStatusChange,
        onResult: handleResult,
    });

    const modelOk = await scanner.loadModel();
    if (!modelOk) {
        setLoadingState(false);
        setStatus('idle', 'Model failed to load');
        return;
    }

    setLoadingState(true, 'Requesting camera…');
    const camOk = await scanner.startCamera();
    if (!camOk) {
        setLoadingState(false);
        setStatus('idle', 'Camera unavailable');
        return;
    }

    setLoadingState(false);
    scanner.startLoop();
    isScanning = true;
}

function stopScanner() {
    isScanning = false;
    if (scanner) {
        scanner.destroy();
        scanner = null;
    }
    if (threePanel) {
        threePanel.hide();
    }
    hideInfoPanel();
    currentKey = null;
    showPage('home');
}

/* ═══════════════════════════════════════════════════
   4. Event handlers from CameraScanner
══════════════════════════════════════════════════ */
function handleStatusChange(status, label) {
    setStatus(status, label);
}

function handleResult({ detected, plantKey, confidence }) {
    if (!detected) {
        if (currentKey) {
            /* slowly fade away after losing detection */
            // don't immediately hide — debounce via counter
        }
        return;
    }

    /* new plant or same plant */
    if (plantKey !== currentKey) {
        currentKey = plantKey;
        const data = (plantDB.plants || {})[plantKey];
        if (!data) return;

        /* update HTML info panel */
        renderInfoPanel(data, confidence);
        showInfoPanel();

        /* update 3D panel */
        if (threePanel) threePanel.show(data);
    } else {
        /* same plant — update confidence bar */
        updateConfidence(confidence);
    }
}

/* ═══════════════════════════════════════════════════
   5. Info panel rendering
══════════════════════════════════════════════════ */
function renderInfoPanel(d, confidence) {
    /* header */
    $('plant-emoji').textContent = d.emoji || '🌿';
    $('plant-name').textContent = d.name || '';
    $('plant-sci').textContent = d.scientificName || '';

    /* confidence */
    updateConfidence(confidence);

    /* stats grid */
    const g = $('stats-grid');
    const stats = [
        { icon: '⚗️', label: 'pH Range', value: `${d.phRange.min}–${d.phRange.max}`, unit: `optimal ${d.phRange.optimal}` },
        { icon: '💧', label: 'Water Level', value: d.waterLevel || 'High', unit: '' },
        { icon: '🌡️', label: 'Water Temp', value: `${d.waterTemp.min}–${d.waterTemp.max}`, unit: d.waterTemp.unit },
        { icon: '⚡', label: 'EC Level', value: `${d.ec.min}–${d.ec.max}`, unit: d.ec.unit },
        { icon: '☀️', label: 'Light Hours', value: `${d.lightHours}h`, unit: 'per day' },
        { icon: '🌱', label: 'Growth Stage', value: d.currentStage || '—', unit: `harvest ~${d.harvestDays}d` },
    ];
    g.innerHTML = stats.map((s, i) => `
    <div class="stat-card" style="animation-delay:${i * 0.06}s">
      <div class="stat-icon">${s.icon}</div>
      <div class="stat-label">${s.label}</div>
      <div class="stat-value">${s.value}</div>
      <div class="stat-unit">${s.unit}</div>
    </div>
  `).join('');

    /* nutrients */
    const n = d.nutrients;
    const lvl = { low: 35, medium: 65, high: 95 };
    $('nut-container').innerHTML = `
    <div class="nutrient-row">
      <span class="nutrient-name">N</span>
      <div class="nutrient-track"><div class="nutrient-fill n" style="width:${lvl[n.nitrogen.level] || 65}%"></div></div>
      <span class="nutrient-val">${n.nitrogen.value} ${n.nitrogen.unit}</span>
    </div>
    <div class="nutrient-row">
      <span class="nutrient-name">P</span>
      <div class="nutrient-track"><div class="nutrient-fill p" style="width:${lvl[n.phosphorus.level] || 55}%"></div></div>
      <span class="nutrient-val">${n.phosphorus.value} ${n.phosphorus.unit}</span>
    </div>
    <div class="nutrient-row">
      <span class="nutrient-name">K</span>
      <div class="nutrient-track"><div class="nutrient-fill k" style="width:${lvl[n.potassium.level] || 70}%"></div></div>
      <span class="nutrient-val">${n.potassium.value} ${n.potassium.unit}</span>
    </div>
    <div class="nutrient-row" style="margin-top:4px">
      <span class="nutrient-name">Ca</span>
      <div class="nutrient-track"><div class="nutrient-fill" style="width:62%;background:linear-gradient(90deg,#06b6d4,#0ea5e9)"></div></div>
      <span class="nutrient-val">${n.calcium.value} ${n.calcium.unit}</span>
    </div>
    <div class="nutrient-row">
      <span class="nutrient-name">Mg</span>
      <div class="nutrient-track"><div class="nutrient-fill" style="width:42%;background:linear-gradient(90deg,#d946ef,#a21caf)"></div></div>
      <span class="nutrient-val">${n.magnesium.value} ${n.magnesium.unit}</span>
    </div>
  `;

    /* growth stages */
    const stagesEl = $('stages-container');
    if (d.growthStages && stagesEl) {
        stagesEl.innerHTML = d.growthStages.map((s, i) => {
            const active = s.stage === d.currentStage;
            return `
        <div class="stage-item ${active ? 'active' : ''}">
          <div class="stage-dot ${active ? 'glow' : ''}"></div>
          <div>
            <div class="stage-name">${s.stage} <span class="stage-days">${s.days}d</span></div>
            <div class="stage-desc">${s.description}</div>
          </div>
        </div>
      `;
        }).join('');
    }

    /* tips */
    const tipsEl = $('tips-container');
    if (tipsEl && d.tips) {
        tipsEl.innerHTML = d.tips.map(t => `
      <div class="tip-row"><span class="tip-text">${t}</span></div>
    `).join('');
    }
}

function updateConfidence(conf) {
    const pct = Math.round((conf || 0) * 100);
    const bar = $('conf-bar');
    const lbl = $('conf-pct');
    if (bar) bar.style.width = `${Math.min(pct * 1.5, 100)}%`;  // scale up for display
    if (lbl) lbl.textContent = `${Math.min(pct * 2, 99)}%`;
}

/* ═══════════════════════════════════════════════════
   6. UI helpers
══════════════════════════════════════════════════ */
function showInfoPanel() { $('info-panel')?.classList.add('visible'); }
function hideInfoPanel() { $('info-panel')?.classList.remove('visible'); }

function setStatus(state, label) {
    const pill = $('status-pill');
    if (!pill) return;
    pill.className = `status-pill ${state}`;
    pill.innerHTML = `<span class="status-dot"></span><span>${label || state}</span>`;
}

function setLoadingState(show, msg) {
    const overlay = $('loading-overlay');
    const label = $('loader-label');
    if (!overlay) return;
    if (show) {
        if (label) label.textContent = msg || 'Loading…';
        overlay.classList.remove('hidden');
    } else {
        overlay.classList.add('hidden');
    }
}

function openInstructions() { $('modal-backdrop')?.classList.add('open'); }
function closeInstructions() { $('modal-backdrop')?.classList.remove('open'); }
