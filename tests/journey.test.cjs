const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { runInNewContext } = require('node:vm');

const script = readFileSync(resolve(__dirname, '..', 'js', 'script.js'), 'utf8');
const source = script.slice(script.indexOf('function setupJourney()'));
const JourneyLayout = require('../js/journey-layout.js');
const flush = () => new Promise((r) => setTimeout(r, 0));

function classes() {
  const set = new Set();
  return { set, add: (v) => set.add(v), remove: (v) => set.delete(v), contains: (v) => set.has(v),
    toggle: (v, on) => { if (on === undefined ? !set.has(v) : on) set.add(v); else set.delete(v); } };
}
function element(extra = {}) {
  const attrs = {}, styles = {};
  return { dataset: {}, classList: classes(), style: { setProperty: (k, v) => { styles[k] = v; } }, styles, attrs,
    setAttribute: (k, v) => { attrs[k] = v; }, removeAttribute: (k) => { delete attrs[k]; },
    addEventListener() {}, getBoundingClientRect: () => ({ top: 0, bottom: 0, left: 0, width: 0, height: 0 }), ...extra };
}

// Sections, top to bottom, at fixed page offsets; the window scrolls over them.
const SECTIONS = { portfolio: 1100, services: 4800, about: 5900, pricing: 6800, contact: 7900 };

function start({ theme = 'dark', reduced = false, saveData = false, webgl = true, failLoads = 0 } = {}) {
  const events = {}, connectionEvents = {}, warnings = [], journeys = [];
  let themeChanged, motionChanged, clicked, onScroll, loads = 0, failuresLeft = failLoads;
  const scene = { running: false, theme: null, starts: 0, stills: 0,
    start() { this.running = true; this.starts++; }, stop() { this.running = false; },
    setTheme(t) { this.theme = t; }, setJourney(j) { journeys.push(j); }, setPointer() {}, resize() {},
    renderStill() { this.stills++; } };
  const root = element({ dataset: { theme }, scrollHeight: 8700 });
  const motion = { matches: reduced, addEventListener: (_, fn) => { motionChanged = fn; } };
  const connection = { saveData, addEventListener: (_, fn) => { connectionEvents.change = fn; } };
  const toggle = element({ hidden: true, textContent: '', addEventListener: (_, fn) => { clicked = fn; } });
  const status = { textContent: '' };
  const canvas = {};
  const hero = element();
  const window = {
    innerHeight: 900, innerWidth: 1440, scrollY: 0, JourneyLayout,
    addEventListener: (name, fn) => { if (name === 'scroll') onScroll = fn; },
    WebGLRenderingContext: webgl ? function () {} : undefined,
    matchMedia: (q) => (q.includes('reduced-motion') ? motion : { matches: true, addEventListener() {} }),
    loadJourneyScene: () => {
      loads++;
      if (failuresLeft > 0) { failuresLeft--; return Promise.reject(new Error('Network error')); }
      return Promise.resolve({ createJourneyScene: (c, opts) => { assert.equal(c, canvas); scene.theme = opts.theme; return scene; } });
    },
  };
  const sections = Object.fromEntries(Object.entries(SECTIONS).map(([id, top]) =>
    [id, element({ getBoundingClientRect: () => ({ top: top - window.scrollY, bottom: top - window.scrollY + 900, height: 900 }) })]));
  const links = Object.keys(SECTIONS).map((id) => element({ dataset: { rail: id } }));
  const rail = element({ querySelectorAll: () => links,
    getBoundingClientRect: () => ({ left: 1414, width: 20, top: 180, bottom: 720, height: 540 }) });
  const spot = element({ dataset: { journeyPose: 'hero' },
    getBoundingClientRect: () => ({ top: -window.scrollY, bottom: 900 - window.scrollY, left: 900, right: 1440, width: 540, height: 900 }) });
  const document = {
    documentElement: root, hidden: false, body: {},
    querySelector: (sel) => ({ '.hero': hero, '.journey-rail': rail })[sel] || null,
    querySelectorAll: (sel) => (sel === '[data-journey-pose]' ? [spot] : []),
    getElementById: (id) => ({ 'journey-canvas': canvas, 'hero-motion-toggle': toggle, 'hero-motion-status': status, ...sections })[id],
    addEventListener: (name, fn) => { events[name] = fn; },
  };
  runInNewContext(source, {
    document, window, navigator: { connection }, console: { warn: (...args) => warnings.push(args) },
    requestAnimationFrame: (fn) => { fn(); return 0; }, Promise,
    MutationObserver: class { constructor(fn) { themeChanged = fn; } observe() {} },
  });
  return {
    scene, toggle, status, warnings, journeys, links, rail,
    heroClasses: hero.classList.set, rootClasses: root.classList.set,
    get loads() { return loads; },
    click: () => clicked(),
    scroll: (y) => { window.scrollY = y; onScroll(); },
    theme: (value) => { root.dataset.theme = value; themeChanged(); },
    hidden: (value) => { document.hidden = value; events.visibilitychange(); },
    motion: (value) => { motion.matches = value; motionChanged(); },
    data: (value) => { connection.saveData = value; connectionEvents.change(); },
  };
}

test('loads the 3D scene once, in the current theme, and starts it', async () => {
  for (const theme of ['dark', 'light']) {
    const app = start({ theme });
    await flush();
    assert.equal(app.loads, 1);
    assert.equal(app.scene.theme, theme);
    assert.equal(app.scene.running, true);
    assert.equal(app.heroClasses.has('has-3d'), true);
    assert.equal(app.toggle.hidden, false);
    assert.equal(app.toggle.textContent, 'Pause 3D animation');
  }
});
test('theme changes recolour the scene and a manual pause is preserved', async () => {
  const app = start();
  await flush();
  app.click();
  assert.equal(app.scene.running, false);
  assert.equal(app.toggle.textContent, 'Play 3D animation');
  app.theme('light');
  assert.equal(app.scene.theme, 'light');
  assert.equal(app.scene.running, false);
  assert.ok(app.scene.stills > 0, 'paused scene redraws a still frame in the new colours');
  app.click();
  assert.equal(app.scene.running, true);
  assert.equal(app.loads, 1);
});
test('a hidden tab pauses the scene and showing it resumes', async () => {
  const app = start();
  await flush();
  app.hidden(true);
  assert.equal(app.scene.running, false);
  app.hidden(false);
  assert.equal(app.scene.running, true);
});
test('scrolling tells the scene where the logo goes', async () => {
  const app = start();
  await flush();
  assert.equal(app.rootClasses.has('journey-on'), true);
  assert.equal(app.rootClasses.has('has-journey'), true);
  const first = app.journeys.at(-1);
  assert.equal(first.primary.pose, 'hero');
  app.scroll(3000);
  const later = app.journeys.at(-1);
  assert.equal(later.primary, null, 'between chapters the logo docks on the rail');
  assert.ok(later.rail && later.rail.x === 1424, 'rail position comes from the rail element');
  assert.ok(later.progress > 0.3 && later.progress < 0.4);
});
test('reduced motion and data saving never download the scene without opt-in', async () => {
  for (const option of [{ reduced: true }, { saveData: true }]) {
    const app = start(option);
    await flush();
    assert.equal(app.loads, 0);
    assert.match(app.status.textContent, /preference/);
    assert.equal(app.toggle.hidden, false);
    app.click();
    await flush();
    assert.equal(app.loads, 1);
    assert.equal(app.scene.running, true);
    assert.equal(app.status.textContent, '');
  }
});
test('changes to motion or data preferences immediately stop the animation', async () => {
  for (const change of ['motion', 'data']) {
    const app = start();
    await flush();
    app[change](true);
    assert.equal(app.scene.running, false);
    app[change](false);
    assert.equal(app.scene.running, true);
  }
});
test('a failed load is reported and retry loads again', async () => {
  const app = start({ failLoads: 1 });
  await flush();
  assert.equal(app.toggle.textContent, 'Retry 3D animation');
  assert.match(app.status.textContent, /could not load/);
  assert.equal(app.warnings.length, 1);
  assert.equal(app.heroClasses.has('has-3d'), false);
  assert.equal(app.rootClasses.has('journey-on'), false, 'no room is kept for a logo that failed to load');
  app.click();
  await flush();
  assert.equal(app.loads, 2);
  assert.equal(app.scene.running, true);
  assert.equal(app.status.textContent, '');
});
test('without WebGL the poster stays and nothing is downloaded', async () => {
  const app = start({ webgl: false });
  await flush();
  assert.equal(app.loads, 0);
  assert.equal(app.toggle.hidden, true);
  assert.equal(app.rootClasses.has('journey-on'), false);
});
test('the rail tracks progress and marks the current section, even without WebGL', () => {
  const app = start({ webgl: false });
  assert.equal(app.rail.classList.contains('is-visible'), false);
  assert.match(app.links[0].styles['--at'], /%$/);
  app.scroll(5000);
  assert.equal(app.rail.classList.contains('is-visible'), true);
  const current = app.links.filter((l) => l.attrs['aria-current']);
  assert.equal(current.length, 1);
  assert.equal(current[0].dataset.rail, 'services');
  assert.equal(app.links[0].classList.contains('is-passed'), true);
  assert.equal(app.links[3].classList.contains('is-passed'), false);
  assert.ok(Number(app.rail.styles['--progress']) > 0.6);
});
test('reduced motion keeps the rail and does not reserve room for the logo', async () => {
  const app = start({ reduced: true });
  await flush();
  assert.equal(app.rootClasses.has('journey-on'), false);
  app.scroll(5000);
  assert.equal(app.rail.classList.contains('is-visible'), true);
});
