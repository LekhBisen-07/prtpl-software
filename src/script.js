// =====================================================
//  PRTPL — script.js
// =====================================================

const PAGES = ['dashboard', 'database', 'vehicles', 'settings'];
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

// ========== THEME SETTINGS (saved in the browser) ==========
const ACCENTS = {
  orange: { main: '#ff4d00', alt: '#00e5ff' },
  cyan:   { main: '#00e5ff', alt: '#a855f7' },
  purple: { main: '#a855f7', alt: '#00e5ff' },
  green:  { main: '#22c55e', alt: '#00e5ff' },
  gold:   { main: '#f59e0b', alt: '#ef4444' },
  red:    { main: '#ef4444', alt: '#f59e0b' }
};
const SPEEDS = { calm: 1.8, smooth: 1, energetic: 0.5 };
const DEFAULTS = { anim: true, animStyle: 'smooth', accent: 'orange', bg: 'dusk' };
const STORE_KEY = 'prtpl-theme';

let settings = { ...DEFAULTS };
try {
  settings = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(STORE_KEY) || '{}') };
} catch (e) { /* storage unavailable – use defaults */ }

function saveSettings() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(settings)); } catch (e) {}
}

let accentRGB = '255,77,0';

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`;
}

function applySettings() {
  const root = document.documentElement;
  const a = ACCENTS[settings.accent] || ACCENTS.orange;

  root.style.setProperty('--orange', a.main);
  root.style.setProperty('--cyan', a.alt);
  accentRGB = hexToRgb(a.main);
  root.style.setProperty('--accent-rgb', accentRGB);
  root.style.setProperty('--t', SPEEDS[settings.animStyle] || 1);

  document.body.dataset.bg = settings.bg;
  document.body.classList.toggle('anim-off', !settings.anim);

  // sync the controls
  const sw = $('#animSwitch');
  if (sw) sw.setAttribute('aria-checked', String(settings.anim));
  $$('#animStyle button').forEach(b => b.classList.toggle('active', b.dataset.v === settings.animStyle));
  $$('#bgPicks button').forEach(b => b.classList.toggle('active', b.dataset.v === settings.bg));
  $$('#accentPicks span').forEach(s => s.classList.toggle('active', s.dataset.accent === settings.accent));
}

// ========== BRAND TEXT (shared by intro + logo) ==========
function buildBrand(el, animated) {
  const text = 'PRTPL';
  el.innerHTML = '';
  [...text].forEach((c, i) => {
    const s = document.createElement('span');
    s.className = 'ch' + (c === ' ' ? ' sp' : '') + '';
    s.textContent = c === ' ' ? '\u00A0' : c;
    if (animated) s.style.setProperty('--k', i);
    el.appendChild(s);
  });
}

const logoEl = $('#logoText');
const introEl = $('#intro');
const introBrand = $('#introBrand');
buildBrand(logoEl, false);
buildBrand(introBrand, true);

// ========== INTRO: centre → top-left logo (once per open) ==========
function finishIntro() {
  document.body.classList.add('ready');
  if (introEl) introEl.remove();
}

function runIntro() {
  if (!settings.anim) { finishIntro(); return; }

  const lettersDone = 15 * 70 + 200 + 900;   // last letter finished
  const hold = 500;                          // pause in the centre

  setTimeout(() => {
    const lr = logoEl.getBoundingClientRect();
    const br = introBrand.getBoundingClientRect();
    const scale = lr.width / br.width;
    const dx = (lr.left + lr.width / 2) - (br.left + br.width / 2);
    const dy = (lr.top + lr.height / 2) - (br.top + br.height / 2);

    introEl.classList.add('fly');
    const fly = introBrand.animate(
      [
        { transform: 'translate(0,0) scale(1)' },
        { transform: `translate(${dx}px,${dy}px) scale(${scale})` }
      ],
      { duration: 1300, easing: 'cubic-bezier(0.77, 0, 0.18, 1)', fill: 'forwards' }
    );
    fly.onfinish = finishIntro;
  }, lettersDone + hold);
}

// ========== CURSOR ==========
const cursorEl = document.createElement('div');
cursorEl.className = 'real-cursor';
cursorEl.style.cssText = `
  position: fixed;
  left: -50px;
  top: -50px;
  width: 18px;
  height: 18px;
  border: 2px solid var(--orange);
  border-radius: 50%;
  pointer-events: none;
  z-index: 9999;
  transform: translate(-50%, -50%);
  transition: width 0.15s, height 0.15s, border-color 0.2s;
  mix-blend-mode: difference;
`;
document.body.appendChild(cursorEl);

document.addEventListener('mousemove', e => {
  cursorEl.style.left = e.clientX + 'px';
  cursorEl.style.top = e.clientY + 'px';
});

const HOVER_SEL = 'a, button, .cta, .nav li, .truck-card, .color-picks span, .style-picks button, .logo, .swatches span, .seg button, .switch';
document.addEventListener('mouseover', e => {
  if (e.target.closest && e.target.closest(HOVER_SEL)) {
    cursorEl.style.width = '42px';
    cursorEl.style.height = '42px';
    cursorEl.style.borderColor = 'var(--cyan)';
  }
});
document.addEventListener('mouseout', e => {
  if (e.target.closest && e.target.closest(HOVER_SEL)) {
    cursorEl.style.width = '18px';
    cursorEl.style.height = '18px';
    cursorEl.style.borderColor = 'var(--orange)';
  }
});

// ========== PAGE NAVIGATION ==========
function goTo(pageId) {
  const page = document.getElementById(pageId);
  if (!page) return;

  $$('.page').forEach(p => p.classList.remove('active'));
  $$('.nav li').forEach(l => l.classList.remove('active'));

  page.classList.add('active');
  const navItem = $(`.nav li[data-page="${pageId}"]`);
  if (navItem) navItem.classList.add('active');
}

$$('.nav li').forEach(li => {
  li.addEventListener('click', () => goTo(li.dataset.page));
});

// ========== PARTICLE SYSTEM ==========
const canvas = document.getElementById('particles');
const ctx = canvas.getContext('2d');
let particles = [];
let w, h;

function resize() {
  w = canvas.width = window.innerWidth;
  h = canvas.height = window.innerHeight;
}
window.addEventListener('resize', resize);
resize();

class Particle {
  constructor() {
    this.reset();
  }
  reset() {
    this.x = Math.random() * w;
    this.y = Math.random() * h;
    this.size = Math.random() * 2 + 0.5;
    this.speedX = (Math.random() - 0.5) * 0.4;
    this.speedY = (Math.random() - 0.5) * 0.3 - 0.1;
    this.opacity = Math.random() * 0.4 + 0.1;
    this.life = Math.random() * 100 + 50;
  }
  update() {
    const k = 1 / (SPEEDS[settings.animStyle] || 1);
    this.x += this.speedX * k;
    this.y += this.speedY * k;
    this.life--;
    if (this.life <= 0 || this.x < 0 || this.x > w || this.y < 0 || this.y > h) {
      this.reset();
      this.y = h + 10;
    }
  }
  draw() {
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(${accentRGB}, ${this.opacity})`;
    ctx.fill();
  }
}

for (let i = 0; i < 60; i++) particles.push(new Particle());

function animateParticles() {
  ctx.clearRect(0, 0, w, h);
  if (settings.anim) {
    particles.forEach(p => {
      p.update();
      p.draw();
    });
  }
  requestAnimationFrame(animateParticles);
}
animateParticles();

// ========== BACKGROUND TRUCKS ==========
const truckLayer = document.getElementById('truckLayer');

function spawnBgTruck() {
  if (!settings.anim) return;

  const truck = document.createElement('div');
  truck.className = 'bg-truck';
  const size = 80 + Math.random() * 120;
  truck.style.width = size + 'px';
  truck.style.height = (size * 0.4) + 'px';
  truck.style.bottom = (10 + Math.random() * 25) + '%';
  truck.style.animationDuration = ((18 + Math.random() * 25) * (SPEEDS[settings.animStyle] || 1)) + 's';
  truck.style.opacity = 0.08 + Math.random() * 0.12;

  truck.innerHTML = `
    <div style="
      width: 100%;
      height: 60%;
      background: #222;
      border-radius: 3px 10px 3px 3px;
      position: relative;
      top: 20%;
    "></div>
  `;

  truckLayer.appendChild(truck);
  setTimeout(() => truck.remove(), 90000);
}

for (let i = 0; i < 4; i++) {
  setTimeout(spawnBgTruck, i * 4000);
}
setInterval(spawnBgTruck, 12000);



// ========== SETTINGS CONTROLS ==========
$('#animSwitch').addEventListener('click', () => {
  settings.anim = !settings.anim;
  saveSettings();
  applySettings();
});

$$('#animStyle button').forEach(b => b.addEventListener('click', () => {
  settings.animStyle = b.dataset.v;
  saveSettings();
  applySettings();
}));

$$('#bgPicks button').forEach(b => b.addEventListener('click', () => {
  settings.bg = b.dataset.v;
  saveSettings();
  applySettings();
}));

$$('#accentPicks span').forEach(s => s.addEventListener('click', () => {
  settings.accent = s.dataset.accent;
  saveSettings();
  applySettings();
}));

$('#resetTheme').addEventListener('click', () => {
  settings = { ...DEFAULTS };
  saveSettings();
  applySettings();
});

// ========== SOUND TOGGLE (visual only) ==========
const soundBtn = document.getElementById('soundToggle');
let soundOn = false;
soundBtn.addEventListener('click', () => {
  soundOn = !soundOn;
  soundBtn.classList.toggle('active', soundOn);
  soundBtn.querySelector('span').textContent = soundOn ? '♫' : '♪';
});

// ========== KEYBOARD NAV ==========
document.addEventListener('keydown', e => {
  if (!document.body.classList.contains('ready')) return;
  const current = $('.page.active').id;
  const idx = PAGES.indexOf(current);

  if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
    goTo(PAGES[(idx + 1) % PAGES.length]);
  }
  if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
    goTo(PAGES[(idx - 1 + PAGES.length) % PAGES.length]);
  }
});

// ========== START ==========
applySettings();
window.addEventListener('load', runIntro);

console.log('%c PRTPL ', 'background:#ff4d00;color:#111;font-size:16px;padding:8px 16px;font-family:monospace;');
