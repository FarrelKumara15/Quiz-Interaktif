(() => {
'use strict';

const $ = id => document.getElementById(id);
const E = window.QuizEngine;

const TEAMS = [
  { primary: '#FF0026', dark: '#A80019', accent: '#FFEA00', helmet: '#FFEA00', ink: '#F5F7FF', labelColor: '#FF6B81', code: 'RED', title: 'Crimson Bull' },
  { primary: '#FFEA00', dark: '#B39F00', accent: '#12142D', helmet: '#FFF7A8', ink: '#12142D', labelColor: '#FFEA00', code: 'YEL', title: 'Sunburst Volt' },
  { primary: '#00E5FF', dark: '#0091A8', accent: '#E6FCFF', helmet: '#E6FCFF', ink: '#12142D', labelColor: '#00E5FF', code: 'CYN', title: 'Electric Cyber' },
  { primary: '#22E560', dark: '#138F3B', accent: '#DCFFE7', helmet: '#DCFFE7', ink: '#12142D', labelColor: '#22E560', code: 'GRN', title: 'Racing Green' }
];
const colors = TEAMS.map(t => t.primary);

// Separate this quiz pack from the old sample bank; existing browser data stays intact.
const STORAGE_KEY = 'adu-pintar-error-correction-v1';
const PREFS_KEY = 'adu-pintar-prefs-v1';
const clone = v => JSON.parse(JSON.stringify(v));
const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const delay = ms => new Promise(resolve => setTimeout(resolve, prefersReducedMotion() ? 0 : ms));

let bank = clone(window.DEFAULT_QUESTIONS);
let state = E.initial();
let history = [];
let busy = false;
let timerId = null;
let deadline = 0;
let lastWholeSec = 10;
let toastId;
let hoveredPos = null;
let muted = false;
let pendingBoardAnimation = null;

try {
  const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
  if (saved && Array.isArray(saved.bank) && saved.state?.teams?.length === 4) {
    bank = validateBank(saved.bank);
    state = saved.state;
    history = (saved.history || []).slice(-80);
    if (state.pending?.running) {
      state.pending.deadline ??= Date.now() + state.pending.ms;
      state.pending.ms = Math.max(0, state.pending.deadline - Date.now());
    }
  }
} catch {
  /* Start safely when stored data is unavailable. */
}

try {
  const prefs = JSON.parse(localStorage.getItem(PREFS_KEY));
  if (prefs && typeof prefs.muted === 'boolean') muted = prefs.muted;
} catch {
  /* Use default unmuted preference when unavailable. */
}

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ bank, state, history }));
    $('saveStatus').textContent = 'Tersimpan otomatis di browser ini';
  } catch {
    $('saveStatus').textContent = 'Penyimpanan browser tidak tersedia · ekspor soal sebagai cadangan';
  }
}

function persistPrefs() {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify({ muted }));
  } catch {
    /* Ignore storage errors for optional preferences. */
  }
}

/* 8-bit Web Audio F1 Synth (zero-dependency, resilient) */
const SoundFX = (() => {
  let ctx = null;

  function getCtx() {
    if (muted) return null;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      if (!ctx) ctx = new AudioCtx();
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return ctx;
    } catch {
      return null;
    }
  }

  function tone(type, f1, f2, duration, gainPeak = 0.08, delaySec = 0) {
    const c = getCtx();
    if (!c) return;
    try {
      const t0 = c.currentTime + delaySec;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(f1, t0);
      if (f2 !== f1) osc.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t0 + duration);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(gainPeak, t0 + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(t0);
      osc.stop(t0 + duration + 0.02);
    } catch {
      /* Ignore audio scheduling failures. */
    }
  }

  function noise(duration, gainPeak = 0.06, delaySec = 0) {
    const c = getCtx();
    if (!c) return;
    try {
      const length = Math.max(1, Math.floor(c.sampleRate * duration));
      const buf = c.createBuffer(1, length, c.sampleRate);
      const data = buf.getChannelData(0);
      for (let k = 0; k < length; k++) data[k] = (Math.random() * 2 - 1) * (1 - k / length);
      const src = c.createBufferSource();
      src.buffer = buf;
      const filter = c.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1100;
      const gain = c.createGain();
      const t0 = c.currentTime + delaySec;
      gain.gain.setValueAtTime(gainPeak, t0);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(c.destination);
      src.start(t0);
    } catch {
      /* Ignore noise synthesis errors. */
    }
  }

  return {
    select() {
      tone('square', 520, 780, 0.065, 0.055);
    },
    lightsOut() {
      tone('square', 440, 440, 0.07, 0.06, 0);
      tone('square', 880, 920, 0.14, 0.075, 0.09);
    },
    tick(urgent) {
      if (urgent) {
        tone('square', 980, 740, 0.065, 0.07);
      } else {
        tone('triangle', 620, 540, 0.035, 0.035);
      }
    },
    drive() {
      tone('sawtooth', 165, 420, 0.22, 0.065, 0);
      tone('square', 330, 520, 0.14, 0.045, 0.09);
    },
    turbo() {
      tone('sawtooth', 190, 880, 0.36, 0.075, 0);
      tone('square', 440, 1180, 0.28, 0.055, 0.06);
      noise(0.24, 0.06, 0.04);
    },
    spinout() {
      tone('sawtooth', 510, 92, 0.34, 0.075, 0);
      noise(0.22, 0.07, 0.02);
    },
    timeout() {
      tone('square', 220, 180, 0.13, 0.065, 0);
      tone('square', 160, 120, 0.2, 0.065, 0.14);
    },
    victory() {
      const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
      const times = [0, 0.11, 0.22, 0.34, 0.5, 0.62];
      const durs = [0.1, 0.1, 0.11, 0.14, 0.1, 0.32];
      notes.forEach((f, idx) => tone('square', f, f, durs[idx], 0.07, times[idx]));
    }
  };
})();

function renderMuteBtn() {
  const btn = $('muteBtn');
  if (!btn) return;
  btn.setAttribute('aria-pressed', String(muted));
  btn.setAttribute(
    'aria-label',
    muted ? 'Efek suara dibisukan. Tekan untuk aktifkan.' : 'Efek suara 8-bit aktif. Tekan untuk bisukan.'
  );
  btn.replaceChildren(
    document.createTextNode(muted ? '✕ MUTED ' : '♪ SFX ON '),
    el('kbd', '', 'M')
  );
}

function toggleMute() {
  muted = !muted;
  persistPrefs();
  renderMuteBtn();
  if (!muted) SoundFX.select();
  toast(muted ? 'Efek suara 8-bit dibisukan.' : 'Efek suara 8-bit aktif!');
}

function el(tag, cls, txt) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (txt !== undefined) e.textContent = txt;
  return e;
}

function avatar(i) {
  const t = TEAMS[i] || TEAMS[0];
  const a = el('span', 'team-avatar', String(i + 1));
  a.style.setProperty('--team', t.primary);
  a.style.setProperty('--team-ink', t.ink);
  return a;
}

function toast(text, duration = 3200) {
  $('toast').textContent = text;
  $('toast').classList.add('show');
  clearTimeout(toastId);
  toastId = setTimeout(() => $('toast').classList.remove('show'), duration);
}

function remember() {
  const s = clone(state);
  s.pending = null;
  history.push(s);
  if (history.length > 80) history.shift();
}

function remaining(level) {
  return bank.filter(q => !state.used.includes(q.id) && (!level || q.level === level));
}

function bankTotal() {
  return state.used.length + remaining().length;
}

function validateBank(data) {
  if (!Array.isArray(data) || data.length > 1000) {
    throw Error('Gunakan daftar JSON berisi maksimal 1.000 soal.');
  }
  const ids = new Set();
  return data.map(q => {
    if (
      !q ||
      !['easy', 'hard'].includes(q.level) ||
      typeof q.text !== 'string' ||
      !q.text.trim() ||
      q.text.length > 500 ||
      typeof q.answer !== 'string' ||
      !q.answer.trim() ||
      q.answer.length > 60
    ) {
      throw Error('Setiap soal harus memiliki level easy/hard, text (maks. 500 karakter), dan answer (maks. 60 karakter).');
    }
    const id = typeof q.id === 'string' && q.id && !ids.has(q.id) ? q.id : crypto.randomUUID();
    ids.add(id);
    return { id, level: q.level, text: q.text.trim(), answer: q.answer.trim().toUpperCase() };
  });
}

/* Crisp 16-bit top-down Pixel F1 Car SVG (controlled static constants only) */
function f1CarSvg(i, mini = false) {
  const t = TEAMS[i] || TEAMS[0];
  const cls = mini ? 'team-mini-car' : 'f1-car';
  const exhaustMarkup = mini
    ? ''
    : `<g class="exhaust">
        <rect x="-4" y="6" width="5" height="4" fill="#FF0026"/>
        <rect x="-2" y="7" width="3" height="2" fill="#FFEA00"/>
        <rect x="-5" y="7" width="2" height="2" fill="#F5F7FF"/>
      </g>
      <g class="exhaust-turbo">
        <rect x="-9" y="5" width="7" height="6" fill="#00E5FF"/>
        <rect x="-7" y="6" width="5" height="4" fill="#FFEA00"/>
        <rect x="-11" y="7" width="3" height="2" fill="#F5F7FF"/>
      </g>`;

  return `<svg class="${cls}" viewBox="0 0 28 16" shape-rendering="crispEdges" aria-hidden="true">
    ${exhaustMarkup}
    <!-- Rear Wing -->
    <rect x="1" y="2" width="3" height="12" fill="${t.primary}"/>
    <rect x="1" y="2" width="3" height="2" fill="${t.accent}"/>
    <rect x="1" y="12" width="3" height="2" fill="${t.accent}"/>
    <rect x="0" y="2" width="1" height="12" fill="#070816"/>
    <!-- Rear Tires -->
    <rect x="5" y="1" width="5" height="3" fill="#0D0F24"/>
    <rect x="6" y="1" width="2" height="1" fill="#6674A3"/>
    <rect x="5" y="12" width="5" height="3" fill="#0D0F24"/>
    <rect x="6" y="14" width="2" height="1" fill="#6674A3"/>
    <!-- Front Tires -->
    <rect x="18" y="1" width="4" height="3" fill="#0D0F24"/>
    <rect x="19" y="1" width="2" height="1" fill="#6674A3"/>
    <rect x="18" y="12" width="4" height="3" fill="#0D0F24"/>
    <rect x="19" y="14" width="2" height="1" fill="#6674A3"/>
    <!-- Suspension Struts -->
    <rect x="7" y="4" width="2" height="8" fill="#3B497A"/>
    <rect x="19" y="4" width="2" height="8" fill="#3B497A"/>
    <!-- Chassis & Sidepods -->
    <rect x="4" y="5" width="16" height="6" fill="${t.primary}"/>
    <rect x="6" y="4" width="11" height="8" fill="${t.primary}"/>
    <rect x="6" y="11" width="11" height="1" fill="${t.dark}"/>
    <rect x="4" y="6" width="7" height="1" fill="${t.accent}"/>
    <rect x="4" y="9" width="7" height="1" fill="${t.accent}"/>
    <!-- Cockpit & Driver Helmet -->
    <rect x="11" y="6" width="5" height="4" fill="#12142D"/>
    <rect x="12" y="6" width="3" height="4" fill="${t.helmet}"/>
    <rect x="14" y="7" width="1" height="2" fill="#12142D"/>
    <!-- Nose Cone -->
    <rect x="19" y="6" width="6" height="4" fill="${t.primary}"/>
    <rect x="20" y="7" width="4" height="2" fill="${t.accent}"/>
    <rect x="24" y="7" width="2" height="2" fill="${t.primary}"/>
    <!-- Front Wing -->
    <rect x="24" y="2" width="3" height="12" fill="${t.primary}"/>
    <rect x="25" y="2" width="2" height="2" fill="${t.accent}"/>
    <rect x="25" y="12" width="2" height="2" fill="${t.accent}"/>
    <rect x="27" y="2" width="1" height="12" fill="#070816"/>
  </svg>`;
}

function trackAngle(pos) {
  if (pos >= 30) return 0;
  if (pos % 6 === 0) return -90;
  const r = Math.floor((pos - 1) / 6);
  return r % 2 ? 180 : 0;
}

function sectorOf(pos) {
  return pos <= 10 ? 1 : pos <= 20 ? 2 : 3;
}

function buildBoard() {
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 6; col++) {
      const r = 4 - row;
      const n = r * 6 + (r % 2 ? 6 - col : col + 1);
      const sector = sectorOf(n);
      const cls = 'cell s' + sector + (n === 1 ? ' start' : n === 30 ? ' finish' : '');
      const cell = el('div', cls);
      cell.dataset.position = String(n);
      cell.tabIndex = 0;
      cell.setAttribute('aria-label', 'Petak ' + n + ', Sektor ' + sector + (n === 1 ? ', Start' : n === 30 ? ', Finish' : ''));
      cell.append(el('span', 'cell-num', String(n).padStart(2, '0')));
      if (n === 1 || n === 30) {
        cell.append(el('span', 'cell-label', n === 1 ? 'START' : 'FINISH'));
      } else if (n === 11 || n === 21) {
        cell.append(el('span', 'cell-sector', 'S' + sector));
      }
      if (n === 30) {
        cell.append(el('span', 'finish-mark', '🏁'));
      } else {
        cell.append(el('span', 'cell-dir', n % 6 === 0 ? '↑' : r % 2 ? '←' : '→'));
      }
      $('cells').append(cell);
    }
  }

  for (let i = 0; i < 4; i++) {
    const p = el('div', 'piece');
    p.id = 'piece-' + i;
    p.style.setProperty('--team', TEAMS[i].primary);
    p.style.setProperty('--accent', TEAMS[i].accent);
    p.style.setProperty('--team-ink', TEAMS[i].ink);
    p.setAttribute('aria-label', 'Mobil F1 Kelompok ' + (i + 1) + ' (' + TEAMS[i].title + ')');

    const sprite = el('div', 'car-sprite');
    sprite.innerHTML = f1CarSvg(i, false);

    const badge = el('span', 'car-badge', String(i + 1));
    badge.setAttribute('aria-hidden', 'true');

    p.append(sprite, badge);
    $('pieces').append(p);
  }
}

function pieceCoords(i, pos) {
  const colRatio = i % 2 ? 0.72 : 0.28;
  const rowRatio = i < 2 ? 0.36 : 0.72;
  const cell = $('cells').querySelector('.cell[data-position="' + pos + '"]');
  if (cell && cell.offsetWidth > 0 && cell.offsetHeight > 0) {
    return {
      x: cell.offsetLeft + cell.offsetWidth * colRatio,
      y: cell.offsetTop + cell.offsetHeight * rowRatio
    };
  }
  const { row, col } = E.coords(pos);
  const board = $('board');
  const pad = 5;
  const gap = 5;
  const cw = (board.clientWidth - pad * 2 - gap * 5) / 6;
  const ch = (board.clientHeight - pad * 2 - gap * 4) / 5;
  return {
    x: pad + col * (cw + gap) + cw * colRatio,
    y: pad + row * (ch + gap) + ch * rowRatio
  };
}

function pieceAt(i, pos, angleOverride) {
  const pt = pieceCoords(i, pos);
  const p = $('piece-' + i);
  const angle = angleOverride !== undefined ? angleOverride : trackAngle(pos);
  p.style.left = pt.x + 'px';
  p.style.top = pt.y + 'px';
  const sprite = p.querySelector('.car-sprite');
  if (sprite) sprite.style.setProperty('--angle', angle + 'deg');
  p.classList.toggle('selected', state.selected === i);
  return pt;
}

function spawnFxBadge(x, y, text, cls) {
  const fx = $('boardFx');
  const board = $('board');
  if (!fx || !board) return;
  const clampedX = Math.max(54, Math.min(board.clientWidth - 54, x));
  const clampedY = Math.max(28, Math.min(board.clientHeight - 12, y - 6));
  const node = el('div', 'fx-badge ' + cls, text);
  node.style.left = clampedX + 'px';
  node.style.top = clampedY + 'px';
  fx.append(node);
  setTimeout(() => node.remove(), 1200);
}

function spawnSmoke(x, y) {
  if (prefersReducedMotion()) return;
  const fx = $('boardFx');
  if (!fx) return;
  const offsets = [
    [-16, -10], [16, -8], [-12, 12], [14, 10], [0, -14]
  ];
  offsets.forEach(([dx, dy]) => {
    const puff = el('div', 'fx-smoke');
    puff.style.left = x + 'px';
    puff.style.top = y + 'px';
    puff.style.setProperty('--dx', dx + 'px');
    puff.style.setProperty('--dy', dy + 'px');
    fx.append(puff);
    setTimeout(() => puff.remove(), 700);
  });
}

function spawnSparks(x, y) {
  if (prefersReducedMotion()) return;
  const fx = $('boardFx');
  if (!fx) return;
  const offsets = [
    [-14, -10], [12, -12], [-16, 8], [14, 10]
  ];
  offsets.forEach(([dx, dy]) => {
    const sp = el('div', 'fx-spark');
    sp.style.left = x + 'px';
    sp.style.top = y + 'px';
    sp.style.setProperty('--dx', dx + 'px');
    sp.style.setProperty('--dy', dy + 'px');
    fx.append(sp);
    setTimeout(() => sp.remove(), 520);
  });
}

function computeRanks() {
  const order = state.teams
    .map((t, i) => ({ i, position: t.position, points: t.points }))
    .sort((a, b) => b.position - a.position || b.points - a.points || a.i - b.i);
  const ranks = new Array(4).fill(1);
  for (let idx = 0; idx < order.length; idx++) {
    if (
      idx > 0 &&
      order[idx].position === order[idx - 1].position &&
      order[idx].points === order[idx - 1].points
    ) {
      ranks[order[idx].i] = ranks[order[idx - 1].i];
    } else {
      ranks[order[idx].i] = idx + 1;
    }
  }
  return { ranks, order };
}

function renderTelemetry() {
  const bar = $('boardTelemetry');
  if (!bar) return;

  if (hoveredPos !== null) {
    const sector = sectorOf(hoveredPos);
    const lapPct = Math.round(((hoveredPos - 1) / 29) * 100);
    const occupants = state.teams
      .map((t, i) => (t.position === hoveredPos ? 'K' + (i + 1) : null))
      .filter(Boolean);
    const zone = hoveredPos === 1 ? ' · START GRID' : hoveredPos === 30 ? ' · GARIS FINISH' : '';
    const carsLabel = occupants.length ? 'MOBIL: ' + occupants.join(', ') : 'KOSONG';
    bar.classList.add('active-cell');
    bar.textContent =
      'PETAK ' + String(hoveredPos).padStart(2, '0') + '/30' +
      zone +
      ' · SEKTOR ' + sector +
      ' · ' + lapPct + '% LAP · ' + carsLabel;
    return;
  }

  bar.classList.remove('active-cell');
  const { ranks, order } = computeRanks();
  const top = order[0];
  const leaders = order.filter(o => ranks[o.i] === 1);
  const allAtStart = state.teams.every(t => t.position === 1 && t.points === 0);

  if (state.ended) {
    const wNames = state.ended.winners.map(i => 'K' + (i + 1)).join(' & ');
    bar.textContent = 'CHECKERED FLAG · JUARA: ' + wNames + ' · TOTAL ' + state.used.length + ' SOAL';
  } else if (allAtStart) {
    bar.textContent = 'START GRID · 4 TIM SIAP BALAP · ARAHKAN KURSOR KE PETAK UNTUK TELEMETRI';
  } else {
    const leaderText = leaders.length > 1
      ? 'BERSAMA (' + leaders.map(l => 'K' + (l.i + 1)).join(', ') + ')'
      : 'K' + (top.i + 1) + ' ' + TEAMS[top.i].code;
    bar.textContent =
      'LIVE RACE · LEADER P1: ' + leaderText +
      ' (PETAK ' + top.position + '/30 · ' + top.points + ' POIN)' +
      ' · LAP LOG: ' + state.used.length + ' SOAL';
  }
}

function render() {
  for (let i = 0; i < 4; i++) pieceAt(i, state.teams[i].position);

  const { ranks } = computeRanks();
  $('teams').replaceChildren();
  state.teams.forEach((t, i) => {
    const rank = ranks[i];
    const b = el('button', 'team-card' + (state.selected === i ? ' active' : ''));
    b.type = 'button';
    b.style.setProperty('--team', TEAMS[i].primary);
    b.style.setProperty('--team-text', TEAMS[i].labelColor);
    b.setAttribute('aria-pressed', String(state.selected === i));
    b.disabled = busy || !!state.pending || !!state.ended;

    const top = el('div', 'team-top');
    const rankPill = el('span', 'rank-pill rank-' + rank, 'P' + rank);
    const carWrap = el('span');
    carWrap.innerHTML = f1CarSvg(i, true);
    const meta = el('div', 'team-meta');
    meta.append(
      el('span', 'team-name', 'Kelompok ' + (i + 1)),
      el('span', 'team-code', TEAMS[i].code + ' · ' + TEAMS[i].title)
    );
    const keyHint = el('kbd', 'team-key', String(i + 1));
    top.append(rankPill, carWrap, meta, keyHint);

    const bottom = el('div', 'team-bottom');
    bottom.append(
      el('strong', '', String(t.points)),
      el('small', '', 'POIN'),
      el('small', 'team-position', 'PETAK ' + t.position + '/30')
    );

    const track = el('div', 'progress-track');
    const fill = el('i');
    fill.style.width = (((t.position - 1) / 29) * 100) + '%';
    track.append(fill);

    b.append(top, bottom, track);
    b.onclick = () => {
      state.selected = i;
      SoundFX.select();
      persist();
      render();
    };
    $('teams').append(b);
  });

  $('selection').replaceChildren(avatar(state.selected));
  const desc = el('div');
  desc.append(
    el('strong', '', 'Kelompok ' + (state.selected + 1) + ' · ' + TEAMS[state.selected].code),
    el(
      'small',
      '',
      state.ended
        ? 'Balapan selesai'
        : busy
          ? 'Mobil melaju di lintasan…'
          : state.pending
            ? 'Sedang menjawab tantangan'
            : 'Siap gaspol · Petak ' + state.teams[state.selected].position + '/30'
    )
  );
  $('selection').append(desc);

  for (const level of ['easy', 'hard']) {
    $(level + 'Count').textContent = remaining(level).length + ' soal tersedia';
    $(level + 'Btn').disabled = busy || !!state.pending || !!state.ended || !remaining(level).length;
  }

  $('roundCount').textContent = state.used.length + ' soal';
  $('bankCount').textContent = String(bank.length);
  $('undoBtn').disabled = busy || !!state.pending || !history.length;
  $('bankBtn').disabled = busy || !!state.pending;
  $('resetBtn').disabled = busy || !!state.pending;
  document.querySelectorAll('[data-move]').forEach(b => {
    b.disabled = busy || !!state.pending || !!state.ended;
  });

  $('activity').replaceChildren();
  if (!state.logs.length) {
    const d = el('div', 'activity-empty');
    d.append(el('span', '', '🏁'), el('p', '', 'Grid siap. Siapa yang start duluan?'));
    $('activity').append(d);
  } else {
    state.logs.slice(0, 6).forEach(l => {
      const d = el('div', 'log-item');
      d.style.setProperty('--team', colors[l.team]);
      const deltaCls = l.delta < 0 ? 'negative' : l.delta === 0 ? 'neutral' : '';
      const deltaTxt = l.delta > 0 ? '+' + l.delta : l.delta === 0 ? '0' : String(l.delta);
      d.append(el('i'), el('span', '', 'K' + (l.team + 1) + ' · ' + l.label), el('b', deltaCls, deltaTxt));
      $('activity').append(d);
    });
  }

  renderTelemetry();
}

async function animate(i, from, to, delta) {
  const p = $('piece-' + i);
  const board = $('board');
  const startPt = pieceAt(i, from);

  if (delta === 0) {
    SoundFX.timeout();
    spawnFxBadge(startPt.x, startPt.y, 'TIME UP', 'fx-timeout');
    await delay(380);
    return;
  }

  if (delta > 0) {
    const isTurbo = delta >= 3;
    if (isTurbo) {
      SoundFX.turbo();
      p.classList.add('turbo');
      board.classList.add('board-shake');
      spawnFxBadge(startPt.x, startPt.y, '+' + delta + ' TURBO DRS!', 'fx-turbo');
      spawnSparks(startPt.x, startPt.y);
    } else {
      SoundFX.drive();
      p.classList.add('boosting');
      spawnFxBadge(startPt.x, startPt.y, '+' + delta + ' DRIVE', 'fx-drive');
    }

    await delay(140);
    for (let n = from; n < to; ) {
      n += 1;
      const pt = pieceAt(i, n);
      if (isTurbo) spawnSparks(pt.x, pt.y);
      await delay(isTurbo ? 230 : 280);
    }

    await delay(120);
    p.classList.remove('boosting', 'turbo');
    board.classList.remove('board-shake');
    pieceAt(i, to);
    return;
  }

  // delta < 0: Spin-Out penalty
  SoundFX.spinout();
  p.classList.add('spinout');
  spawnSmoke(startPt.x, startPt.y);
  spawnFxBadge(startPt.x, startPt.y, delta + ' SPIN-OUT', 'fx-spinout');
  await delay(460);
  p.classList.remove('spinout');

  for (let n = from; n > to; ) {
    n -= 1;
    pieceAt(i, n);
    await delay(250);
  }
  pieceAt(i, to);
}

function showLetters(reveal) {
  $('letterBoxes').replaceChildren();
  const answer = state.pending.question.answer;
  for (const word of answer.split(/\s+/)) {
    const w = el('div', 'letter-word');
    for (const ch of Array.from(word)) {
      const isLetter = /[\p{L}\p{N}]/u.test(ch);
      w.append(el('span', 'letter' + (reveal ? ' revealed' : ''), reveal || !isLetter ? ch.toUpperCase() : ''));
    }
    $('letterBoxes').append(w);
  }
  $('letterHint').textContent =
    Array.from(answer).filter(c => /[\p{L}\p{N}]/u.test(c)).length +
    ' huruf / angka · ' +
    answer.split(/\s+/).length +
    ' kata';
}

function updateTimer() {
  const p = state.pending;
  if (!p) return;
  const secs = Math.ceil(p.ms / 1000);
  const urgent = p.ms <= 3000;

  $('timer').replaceChildren(document.createTextNode(String(secs)), el('span', '', 'DETIK'));
  $('timer').classList.toggle('urgent', urgent);
  $('timerBtn').textContent = p.running ? 'Ⅱ Pause' : '▷ Mulai';
  $('timerBtn').disabled = !!p.result;
  $('timerLabel').textContent = p.result
    ? 'Soal selesai'
    : p.running
      ? (urgent ? 'AWAS! WAKTU HAMPIR HABIS!' : 'Lampu padam! Jawab sekarang!')
      : 'Timer dijeda · Jawaban tetap bisa dikirim';
  const expired = Number.isFinite(p.ms) && p.ms <= 0;
  $('answerInput').disabled = !!p.result || expired;
  $('submitAnswerBtn').disabled = !!p.result || expired;

  // 5 F1 Start Lights LEDs
  const lights = $('startLights');
  if (lights) {
    const litCount = p.ms <= 0 ? 0 : Math.min(5, Math.ceil(p.ms / 2000));
    const leds = lights.querySelectorAll('.f1-led');
    leds.forEach((led, idx) => {
      const on = idx < litCount;
      led.classList.toggle('on', on);
      led.classList.toggle('urgent', on && urgent && p.running && !p.result);
    });
  }

  // RPM / Fuel bar
  const rpm = $('rpmFill');
  if (rpm) {
    const pct = Math.max(0, Math.min(100, (p.ms / 10000) * 100));
    rpm.style.width = pct + '%';
    rpm.classList.toggle('rpm-amber', p.ms <= 6000 && p.ms > 3000);
    rpm.classList.toggle('rpm-red', p.ms <= 3000);
  }
}

function stopTimer() {
  clearInterval(timerId);
  timerId = null;
  if (state.pending?.running) {
    state.pending.ms = Math.max(0, deadline - Date.now());
    state.pending.running = false;
    state.pending.deadline = null;
  }
}

function tick() {
  const p = state.pending;
  if (!p?.running || p.result) return;
  p.ms = Math.max(0, deadline - Date.now());
  const wholeSec = Math.ceil(p.ms / 1000);
  if (wholeSec !== lastWholeSec && wholeSec > 0 && wholeSec < 10) {
    lastWholeSec = wholeSec;
    SoundFX.tick(wholeSec <= 3);
  }
  updateTimer();
  if (p.ms <= 0) void assess('timeout');
}

function runTimer(resume = false) {
  const p = state.pending;
  if (!p || p.result || (p.running && !resume)) return;
  deadline = resume && Number.isFinite(p.deadline) ? p.deadline : Date.now() + p.ms;
  p.running = true;
  p.deadline = deadline;
  lastWholeSec = Math.ceil(p.ms / 1000);
  clearInterval(timerId);
  timerId = setInterval(tick, 80);
  persist();
  tick();
}

function showQuestion() {
  const p = state.pending;
  $('questionTeam').replaceChildren(
    avatar(p.team),
    document.createTextNode('Kelompok ' + (p.team + 1) + ' · ' + TEAMS[p.team].code)
  );
  $('questionLevel').textContent = p.question.level === 'easy' ? 'DRIVE MUDAH · +1 PETAK' : 'TURBO DRS · +3 PETAK';
  $('questionText').textContent = p.question.text;
  $('answerInput').value = p.answer || '';
  showLetters(false);
  $('answerForm').hidden = false;
  $('cancelQuestionBtn').hidden = false;
  $('continueWrongBtn').hidden = true;
  $('questionFeedback').className = 'feedback';
  $('questionFeedback').textContent = '';
  pendingBoardAnimation = null;
  lastWholeSec = Math.ceil(p.ms / 1000);
  updateTimer();
  if (!$('questionDialog').open) $('questionDialog').showModal();
}

function startQuestion(level) {
  if (busy || state.pending || state.ended) return;
  const available = remaining(level);
  if (!available.length) return;
  const question = available[Math.floor(Math.random() * available.length)];
  state.pending = {
    team: state.selected,
    question: clone(question),
    ms: 10000,
    running: false,
    deadline: null,
    result: null,
    answer: ''
  };
  SoundFX.lightsOut();
  showQuestion();
  runTimer();
  $('answerInput').focus();
  render();
  persist();
}

async function finishAssessment(team, from, to, delta) {
  if (busy) return;
  pendingBoardAnimation = null;
  busy = true;
  render();
  pieceAt(team, from);
  $('questionDialog').close();
  // Paint the uncovered board before starting the F1 track animation.
  $('piece-' + team).scrollIntoView({ behavior: 'instant', block: 'center', inline: 'nearest' });
  await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  await animate(team, from, to, delta);
  busy = false;
  nextRound();
}

async function assess(result) {
  if (!state.pending || state.pending.result || busy) return;
  if (result !== 'timeout' && state.pending.running && Date.now() >= deadline) result = 'timeout';
  stopTimer();
  remember();
  const p = state.pending;
  const from = state.teams[p.team].position;
  E.grade(state, result, bankTotal());
  persist();

  if (result === 'wrong') {
    SoundFX.timeout();
    showLetters(true);
    updateTimer();
    $('answerForm').hidden = true;
    $('cancelQuestionBtn').hidden = true;
    const fb = $('questionFeedback');
    fb.className = 'feedback is-wrong';
    fb.replaceChildren(
      el('span', 'feedback-tag', '✗ JAWABAN SALAH · SPIN-OUT −1 PETAK'),
      el('span', 'feedback-detail', 'Jawaban tim: "' + String(p.answer || '').trim() + '"'),
      el('strong', 'feedback-answer', 'JAWABAN BENAR: ' + p.question.answer)
    );
    $('continueWrongBtn').hidden = false;
    $('continueWrongBtn').focus();
    pendingBoardAnimation = { team: p.team, from, to: state.teams[p.team].position, delta: p.delta };
    return;
  }

  await finishAssessment(p.team, from, state.teams[p.team].position, p.delta);
}

function submitAnswer(event) {
  event.preventDefault();
  const p = state.pending;
  if (!p || p.result || busy) return;
  p.answer = $('answerInput').value;
  const result = E.answerResult(p, p.answer);
  if (result) {
    void assess(result);
    return;
  }
  $('questionFeedback').textContent = 'Isi jawaban sebelum mengirim.';
  persist();
}

function nextRound() {
  if (!state.pending?.result || busy) return;
  const p = state.pending;
  const message =
    p.result === 'correct'
      ? (p.delta >= 3 ? 'TURBO DRS! +' + p.delta + ' petak.' : 'DRIVE! +' + p.delta + ' petak.')
      : p.result === 'wrong'
        ? 'SPIN-OUT! −1 poin (minimum 0).'
        : 'TIME UP! Poin dan posisi tetap.';
  stopTimer();
  state.pending = null;
  $('questionDialog').close();
  persist();
  render();
  toast(
    'Kelompok ' + (p.team + 1) + ' · ' + message + ' Kunci: ' + p.question.answer + '.',
    p.result === 'correct' ? 3200 : 5000
  );
  if (state.ended) showWinner();
}

function clearConfetti() {
  const layer = $('confettiLayer');
  if (layer) layer.replaceChildren();
}

function spawnConfetti() {
  const layer = $('confettiLayer');
  if (!layer) return;
  clearConfetti();
  if (prefersReducedMotion()) return;
  const palette = ['#FF0026', '#FFEA00', '#00E5FF', '#22E560', '#6674A3', '#F5F7FF'];
  for (let k = 0; k < 36; k++) {
    const piece = el('span', 'confetti-piece');
    piece.style.setProperty('--x', ((k * 2.8 + (k % 5) * 1.7) % 98) + '%');
    piece.style.setProperty('--size', (7 + (k % 4) * 2) + 'px');
    piece.style.setProperty('--color', palette[k % palette.length]);
    piece.style.setProperty('--dur', (1.9 + (k % 6) * 0.32) + 's');
    piece.style.setProperty('--delay', ((k % 9) * 0.22) + 's');
    piece.style.setProperty('--drift', ((k % 2 === 0 ? 1 : -1) * (14 + (k % 5) * 9)) + 'px');
    layer.append(piece);
  }
}

function showWinner() {
  const end = state.ended;
  if (!end) return;

  SoundFX.victory();
  $('winnerTitle').textContent =
    end.winners.length > 1
      ? 'Juara Bersama Grand Prix!'
      : 'Kelompok ' + (end.winners[0] + 1) + ' Juara GP!';
  $('winnerReason').textContent =
    end.reason === 'finish'
      ? 'Garis Finish (Petak 30) berhasil ditembus! Podium tertinggi diraih.'
      : 'Bank soal habis. ' +
        (end.winners.length > 1
          ? 'Poin tertinggi diraih bersama di podium utama.'
          : 'Poin tertinggi mengamankan piala Grand Prix.');

  const standings = state.teams
    .map((t, i) => ({ ...t, i }))
    .sort((a, b) =>
      end.reason === 'exhausted'
        ? b.points - a.points || b.position - a.position || a.i - b.i
        : b.position - a.position || b.points - a.points || a.i - b.i
    );

  const container = $('winnerScores');
  container.replaceChildren();

  // Visual Top-3 F1 Podium (P2 Left, P1 Center, P3 Right)
  const podiumOrder = [
    { entry: standings[1], place: 2 },
    { entry: standings[0], place: 1 },
    { entry: standings[2], place: 3 }
  ];
  const stage = el('div', 'podium-stage');
  podiumOrder.forEach(({ entry, place }) => {
    const col = el('div', 'podium-col podium-' + place);
    const av = avatar(entry.i);
    const name = el('span', 'podium-team', 'K' + (entry.i + 1) + ' ' + TEAMS[entry.i].code);
    const pts = el('span', 'podium-pts', entry.points + ' pts');
    const block = el('div', 'podium-block', 'P' + place);
    col.append(av, name, pts, block);
    stage.append(col);
  });
  container.append(stage);

  // Full 4-team classification (preserve tied rank numbers)
  let currentRank = 1;
  standings.forEach((t, idx) => {
    if (idx > 0) {
      const prev = standings[idx - 1];
      const sameStanding = end.reason === 'exhausted'
        ? t.points === prev.points
        : t.position === prev.position && t.points === prev.points;
      if (!sameStanding) currentRank = idx + 1;
    }
    const row = el('div', 'winner-score');
    row.append(
      el('span', 'rank-pill rank-' + currentRank, 'P' + currentRank),
      avatar(t.i),
      el('span', '', 'Kelompok ' + (t.i + 1) + ' · ' + TEAMS[t.i].title),
      el('small', '', 'Petak ' + t.position + '/30'),
      el('b', '', t.points + ' poin')
    );
    container.append(row);
  });

  spawnConfetti();
  if (!$('winnerDialog').open) $('winnerDialog').showModal();
}

let confirmAction = null;
function confirmActionDialog(title, text, action) {
  $('confirmTitle').textContent = title;
  $('confirmText').textContent = text;
  confirmAction = action;
  $('confirmDialog').showModal();
}

$('confirmYes').onclick = () => {
  $('confirmDialog').close();
  const fn = confirmAction;
  confirmAction = null;
  fn?.();
};

$('confirmNo').onclick = () => {
  $('confirmDialog').close();
  confirmAction = null;
};

function resetGame() {
  confirmActionDialog(
    'Mulai balapan baru?',
    'Semua posisi mobil, poin, dan lap log akan direset ke START. Bank soal tetap tersimpan.',
    () => {
      stopTimer();
      for (const d of document.querySelectorAll('dialog[open]')) d.close();
      state = E.initial();
      history = [];
      persist();
      render();
      SoundFX.lightsOut();
      toast('Balapan baru siap! Semua tim F1 di START GRID.');
    }
  );
}

function resetEditor() {
  $('questionForm').reset();
  $('editId').value = '';
  $('cancelEditBtn').hidden = true;
  $('saveQuestionBtn').textContent = 'Tambah soal';
  $('editorStatus').textContent = 'Tambahkan soal sesuai materi kelasmu.';
}

function renderBank() {
  $('bankList').replaceChildren();
  const filter = $('bankFilter').value;
  const list = bank.filter(q => filter === 'all' || q.level === filter);
  if (!list.length) {
    $('bankList').append(el('p', 'muted', 'Belum ada soal di kategori ini. Tambahkan lewat formulir di atas.'));
  }
  for (const q of list) {
    const row = el('div', 'bank-item');
    const content = el('div');
    const actions = el('div', 'actions');
    content.append(
      el('p', '', q.text),
      el(
        'small',
        '',
        (q.level === 'easy' ? 'Mudah (+1)' : 'Sulit (+3)') +
          ' · ' +
          q.answer +
          (state.used.includes(q.id) ? ' · Sudah dipakai' : '')
      )
    );
    const edit = el('button', 'quiet', 'Edit');
    edit.type = 'button';
    const del = el('button', 'quiet', 'Hapus');
    del.type = 'button';

    edit.onclick = () => {
      $('editId').value = q.id;
      $('editLevel').value = q.level;
      $('editText').value = q.text;
      $('editAnswer').value = q.answer;
      $('cancelEditBtn').hidden = false;
      $('saveQuestionBtn').textContent = 'Simpan edit';
      $('editorStatus').textContent = 'Mengedit soal terpilih.';
      $('editText').focus();
    };

    del.onclick = () =>
      confirmActionDialog('Hapus soal ini?', q.text, () => {
        bank = bank.filter(x => x.id !== q.id);
        if ($('editId').value === q.id) resetEditor();
        persist();
        renderBank();
        render();
      });

    actions.append(edit, del);
    row.append(content, actions);
    $('bankList').append(row);
  }
}

$('questionForm').onsubmit = e => {
  e.preventDefault();
  try {
    const question = validateBank([
      {
        id: $('editId').value || crypto.randomUUID(),
        level: $('editLevel').value,
        text: $('editText').value,
        answer: $('editAnswer').value
      }
    ])[0];
    const index = bank.findIndex(q => q.id === question.id);
    if (index >= 0) bank[index] = question;
    else {
      if (bank.length >= 1000) throw Error('Batas bank soal adalah 1.000 soal.');
      bank.push(question);
    }
    resetEditor();
    $('editorStatus').textContent = 'Soal berhasil disimpan.';
    persist();
    renderBank();
    render();
  } catch (err) {
    $('editorStatus').textContent = err.message;
  }
};

$('bankBtn').onclick = () => {
  resetEditor();
  renderBank();
  $('bankDialog').showModal();
};
$('bankFilter').onchange = renderBank;
$('cancelEditBtn').onclick = resetEditor;

$('exportBtn').onclick = () => {
  const url = URL.createObjectURL(new Blob([JSON.stringify(bank, null, 2)], { type: 'application/json' }));
  const a = el('a');
  a.href = url;
  a.download = 'bank-soal-adu-pintar.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
};

$('importBtn').onclick = () => $('importFile').click();
$('importFile').onchange = async e => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    if (file.size > 2000000) throw Error('File terlalu besar. Maksimal 2 MB.');
    const imported = validateBank(JSON.parse(await file.text()));
    confirmActionDialog(
      'Ganti bank soal & reset balapan?',
      'Impor ' +
        imported.length +
        ' soal akan mengganti bank soal dan mengembalikan semua tim ke START. Ekspor bank saat ini terlebih dahulu jika diperlukan.',
      () => {
        bank = imported;
        state = E.initial();
        history = [];
        persist();
        resetEditor();
        renderBank();
        render();
        toast('Bank soal berhasil diimpor.');
      }
    );
  } catch (err) {
    $('editorStatus').textContent = 'Impor gagal: ' + err.message;
  }
  e.target.value = '';
};

$('bankDialog').addEventListener('close', () => {
  if (!state.ended && state.used.length && remaining().length === 0) {
    state.ended = E.outcome(state, bankTotal());
    persist();
    render();
    if (state.ended) showWinner();
  }
});

$('winnerDialog').addEventListener('close', clearConfetti);

$('easyBtn').onclick = () => startQuestion('easy');
$('hardBtn').onclick = () => startQuestion('hard');
$('answerForm').onsubmit = submitAnswer;
$('timerBtn').onclick = () => {
  if (state.pending?.running) {
    stopTimer();
    updateTimer();
    persist();
    $('answerInput').focus();
  } else {
    runTimer();
    $('answerInput').focus();
  }
};
$('answerInput').oninput = e => {
  if (state.pending) {
    state.pending.answer = e.target.value;
    persist();
  }
};

$('cancelQuestionBtn').onclick = () => {
  stopTimer();
  confirmActionDialog(
    'Batalkan soal ini?',
    'Soal tidak dianggap terpakai. Poin dan posisi mobil tidak berubah.',
    () => {
      state.pending = null;
      $('questionDialog').close();
      persist();
      render();
    }
  );
  updateTimer();
  persist();
};

$('continueWrongBtn').onclick = () => {
  if (!pendingBoardAnimation || busy) return;
  const { team, from, to, delta } = pendingBoardAnimation;
  void finishAssessment(team, from, to, delta);
};

$('questionDialog').addEventListener('cancel', e => e.preventDefault());

$('undoBtn').onclick = () => {
  if (!history.length || busy || state.pending) return;
  state = history.pop();
  state.pending = null;
  SoundFX.select();
  persist();
  render();
  toast('Aksi terakhir dibatalkan.');
};

document.querySelectorAll('[data-move]').forEach(b => {
  b.onclick = async () => {
    if (busy || state.pending || state.ended) return;
    remember();
    const i = state.selected;
    const delta = Number(b.dataset.move);
    const from = state.teams[i].position;
    E.move(state, i, delta);
    state.logs.unshift({ team: i, delta, label: 'Koreksi steward' });
    state.ended = E.outcome(state, bankTotal());
    busy = true;
    persist();
    render();
    pieceAt(i, from);
    await animate(i, from, state.teams[i].position, delta);
    busy = false;
    persist();
    render();
    if (state.ended) showWinner();
  };
});

$('rulesBtn').onclick = () => $('rulesDialog').showModal();
document.querySelectorAll('[data-close]').forEach(b => {
  b.onclick = () => $(b.dataset.close).close();
});
$('resetBtn').onclick = resetGame;
$('winnerResetBtn').onclick = resetGame;
$('viewBoardBtn').onclick = () => $('winnerDialog').close();
$('muteBtn').onclick = toggleMute;

$('fullscreenBtn').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    toast('Gunakan F11 untuk layar penuh di browser.');
  }
};

/* Delegated hover / focus telemetry on #cells */
$('cells').addEventListener('pointerover', e => {
  const cell = e.target.closest('.cell[data-position]');
  if (!cell) return;
  const pos = Number(cell.dataset.position);
  if (pos !== hoveredPos) {
    hoveredPos = pos;
    renderTelemetry();
  }
});

$('cells').addEventListener('pointerleave', () => {
  if (hoveredPos !== null) {
    hoveredPos = null;
    renderTelemetry();
  }
});

$('cells').addEventListener('focusin', e => {
  const cell = e.target.closest('.cell[data-position]');
  if (!cell) return;
  hoveredPos = Number(cell.dataset.position);
  renderTelemetry();
});

$('cells').addEventListener('focusout', e => {
  if (!$('cells').contains(e.relatedTarget)) {
    hoveredPos = null;
    renderTelemetry();
  }
});

/* Host Keyboard Shortcuts (guarded strictly against dialogs/inputs/modifiers) */
document.addEventListener('keydown', e => {
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  if (document.querySelector('dialog[open]')) return;
  const active = document.activeElement;
  if (active && (['INPUT', 'TEXTAREA', 'SELECT'].includes(active.tagName) || active.isContentEditable)) {
    return;
  }

  const k = e.key.toLowerCase();
  if (k === 'm') {
    e.preventDefault();
    toggleMute();
    return;
  }

  if (busy || state.pending || state.ended) return;

  if (k >= '1' && k <= '4') {
    e.preventDefault();
    const idx = Number(k) - 1;
    state.selected = idx;
    SoundFX.select();
    persist();
    render();
    return;
  }

  if (k === 'e') {
    e.preventDefault();
    startQuestion('easy');
  } else if (k === 'h') {
    e.preventDefault();
    startQuestion('hard');
  }
});

document.addEventListener('visibilitychange', () => {
  tick();
  persist();
});

window.addEventListener('beforeunload', () => {
  persist();
});

buildBoard();
renderMuteBtn();
new ResizeObserver(() => {
  if (!busy) state.teams.forEach((t, i) => pieceAt(i, t.position));
}).observe($('board'));
render();
persist();

if (state.pending) {
  if (state.pending.result) nextRound();
  else {
    showQuestion();
    if (state.pending.running) runTimer(true);
  }
} else if (state.ended) {
  showWinner();
}
})();
