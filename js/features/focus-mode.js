import { $, esc, fa } from '../core/date.js';
import { findTask } from '../core/state.js';
import { I } from '../ui/icons.js';
import { fmtS, pDur, pLeft, PM } from './pomodoro.js';

/**
 * Full-screen Deep Focus Mode (inspired by Forest / Session)
 * with procedural Web Audio ambient soundscapes (zero audio file downloads, 100% offline).
 */

let ctx = null;
let noiseNode = null;
let gainNode = null;
let filterNode = null;
let curSound = 'off';
let curVol = 0.25;

function ensureAudio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

export function stopAmbient() {
  if (noiseNode) {
    try {
      noiseNode.stop();
      noiseNode.disconnect();
    } catch {}
    noiseNode = null;
  }
  if (filterNode) {
    try {
      filterNode.disconnect();
    } catch {}
    filterNode = null;
  }
  if (gainNode) {
    try {
      gainNode.disconnect();
    } catch {}
    gainNode = null;
  }
  curSound = 'off';
}

export function setAmbient(kind) {
  stopAmbient();
  curSound = kind;
  if (kind === 'off') {
    paintFocusDialog();
    return;
  }
  const ac = ensureAudio();
  if (!ac) return;

  // Generate 4-second looping procedural noise buffer
  const len = ac.sampleRate * 4;
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);

  if (kind === 'brown') {
    let last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      last = (last + 0.02 * w) / 1.02;
      data[i] = last * 3.2;
    }
  } else if (kind === 'rain') {
    // Pink noise for natural soft rain texture
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.96900 * b2 + w * 0.1538520;
      b3 = 0.86650 * b3 + w * 0.3104856;
      b4 = 0.55000 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.08;
      b6 = w * 0.115926;
    }
  } else {
    // Cafe murmur: warm low-mid modulated brown/pink blend
    let last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      last = (last + 0.04 * w) / 1.04;
      const mod = 0.75 + 0.25 * Math.sin((i / ac.sampleRate) * 2.1);
      data[i] = last * 2.4 * mod;
    }
  }

  noiseNode = ac.createBufferSource();
  noiseNode.buffer = buf;
  noiseNode.loop = true;

  filterNode = ac.createBiquadFilter();
  if (kind === 'rain') {
    filterNode.type = 'bandpass';
    filterNode.frequency.value = 1100;
    filterNode.Q.value = 0.7;
  } else if (kind === 'cafe') {
    filterNode.type = 'lowpass';
    filterNode.frequency.value = 650;
  } else {
    filterNode.type = 'lowpass';
    filterNode.frequency.value = 320;
  }

  gainNode = ac.createGain();
  gainNode.gain.value = curVol;

  noiseNode.connect(filterNode);
  filterNode.connect(gainNode);
  gainNode.connect(ac.destination);
  noiseNode.start();
  paintFocusDialog();
}

export function setAmbientVolume(v) {
  curVol = Math.max(0.02, Math.min(0.8, +v || 0.25));
  if (gainNode) gainNode.gain.value = curVol;
}

export function openFocusMode() {
  const dlg = $('#focusDlg');
  if (!dlg) return;
  drawFocusDialog();
  if (!dlg.open) dlg.showModal();
}

export function closeFocusMode() {
  stopAmbient();
  const dlg = $('#focusDlg');
  if (dlg && dlg.open) dlg.close();
}

export function drawFocusDialog() {
  const dlg = $('#focusDlg');
  if (!dlg) return;
  const task = PM.task && PM.tdate ? findTask(PM.task, PM.tdate) : null;
  const left = pLeft();
  const total = pDur(PM.mode) || 1;
  const pct = Math.max(0, Math.min(1, 1 - left / total));
  const R = 104;
  const C = 2 * Math.PI * R;
  const modeLabel = PM.mode === 'work' ? 'تمرکز عمیق' : PM.mode === 'short' ? 'استراحت کوتاه' : 'استراحت بلند';

  dlg.innerHTML = `<div class="focus-wrap">
    <div class="focus-top">
      <span class="tag">${modeLabel}</span>
      <span class="muted num">جلسه‌های امروز: ${fa(PM.count)}</span>
      <button type="button" class="iconbtn" data-act="focusClose" aria-label="خروج از حالت تمرکز">${I.x}</button>
    </div>

    <div class="focus-center">
      <h2 class="focus-title">${task ? esc(task.title) : 'جلسه تمرکز آزاد'}</h2>
      <div class="focus-ring">
        <svg viewBox="0 0 240 240" width="220" height="220" aria-hidden="true">
          <circle cx="120" cy="120" r="${R}" fill="none" stroke="var(--line)" stroke-width="10"/>
          <circle id="fRing" cx="120" cy="120" r="${R}" fill="none" stroke="var(--accent)" stroke-width="10"
            stroke-linecap="round" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${(C * (1 - pct)).toFixed(1)}"
            transform="rotate(-90 120 120)"/>
        </svg>
        <div class="focus-time num" id="fTime">${fmtS(left)}</div>
      </div>

      <div class="focus-ctrls">
        <button type="button" class="btn pri" data-act="pstart">${PM.run ? 'توقف موقت' : 'شروع تمرکز'}</button>
        <button type="button" class="btn" data-act="pskip">شروع مجدد</button>
        ${task && !task.done ? `<button type="button" class="btn" data-act="focusDone" data-id="${task.id}" data-date="${task.date}">${I.chk} کار تمام شد</button>` : ''}
      </div>

      ${
        task && task.subs && task.subs.length
          ? `<div class="focus-subs">
              <h4>زیرکارهای این جلسه</h4>
              ${task.subs
                .map(
                  (s) =>
                    `<label class="fsub"><input type="checkbox" data-act="sub" data-id="${task.id}" data-date="${task.date}" data-sid="${s.id}" ${
                      s.d ? 'checked' : ''
                    }><span class="${s.d ? 'sd' : ''}">${esc(s.t)}</span></label>`
                )
                .join('')}
            </div>`
          : ''
      }
    </div>

    <div class="focus-sound">
      <span class="muted">صدای پس‌زمینه:</span>
      <div class="seg">
        ${[
          ['off', 'خاموش'],
          ['rain', 'باران'],
          ['cafe', 'کافه'],
          ['brown', 'نویز قهوه‌ای']
        ]
          .map(([k, l]) => `<button type="button" class="${curSound === k ? 'on' : ''}" data-act="ambient" data-s="${k}">${l}</button>`)
          .join('')}
      </div>
      ${curSound !== 'off' ? `<input type="range" min="0.05" max="0.6" step="0.05" value="${curVol}" id="ambVol" aria-label="بلندی صدا" style="width:96px">` : ''}
    </div>
  </div>`;
}

export function paintFocusDialog() {
  const dlg = $('#focusDlg');
  if (!dlg || !dlg.open) return;
  const tEl = $('#fTime');
  const rEl = $('#fRing');
  const left = pLeft();
  if (tEl) tEl.textContent = fmtS(left);
  if (rEl) {
    const total = pDur(PM.mode) || 1;
    const pct = Math.max(0, Math.min(1, 1 - left / total));
    const C = 2 * Math.PI * 104;
    rEl.setAttribute('stroke-dashoffset', (C * (1 - pct)).toFixed(1));
  }
}
