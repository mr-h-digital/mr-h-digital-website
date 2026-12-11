const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { runInNewContext } = require('node:vm');

const script = readFileSync(resolve(__dirname, '..', 'js', 'script.js'), 'utf8');
const source = script.slice(script.indexOf('function setupHeroScene()'));
const flush = () => new Promise((r) => setTimeout(r, 0));

function start({ theme = 'dark', reduced = false, saveData = false, inView = true, webgl = true, failLoads = 0 } = {}) {
  const events = {}, connectionEvents = {}, warnings = [];
  const heroClasses = new Set();
  let themeChanged, intersectionChanged, motionChanged, clicked, loads = 0, failuresLeft = failLoads;
  const scene = { running: false, theme: null, starts: 0, stills: 0,
    start() { this.running = true; this.starts++; }, stop() { this.running = false; },
    setTheme(t) { this.theme = t; }, setScroll() {}, setPointer() {}, resize() {}, renderStill() { this.stills++; } };
  const root = { dataset: { theme } };
  const motion = { matches: reduced, addEventListener: (_, fn) => { motionChanged = fn; } };
  const connection = { saveData, addEventListener: (_, fn) => { connectionEvents.change = fn; } };
  const toggle = { hidden: true, textContent: '', addEventListener: (_, fn) => { clicked = fn; } };
  const status = { textContent: '' };
  const canvas = {};
  const hero = {
    classList: { add: (v) => heroClasses.add(v) },
    getBoundingClientRect: () => ({ top: inView ? 0 : 1200, bottom: inView ? 800 : 2000, height: 800 }),
    addEventListener() {},
  };
  const document = {
    documentElement: root, hidden: false,
    querySelector: (sel) => (sel === '.hero' ? hero : null),
    getElementById: (id) => ({ 'hero-canvas': canvas, 'hero-motion-toggle': toggle, 'hero-motion-status': status })[id],
    addEventListener: (name, fn) => { events[name] = fn; },
  };
  const window = {
    innerHeight: 900, innerWidth: 1400, IntersectionObserver: true, addEventListener() {},
    WebGLRenderingContext: webgl ? function () {} : undefined,
    matchMedia: (q) => (q.includes('reduced-motion') ? motion : { matches: true, addEventListener() {} }),
    loadHeroScene: () => {
      loads++;
      if (failuresLeft > 0) { failuresLeft--; return Promise.reject(new Error('Network error')); }
      return Promise.resolve({ createHeroScene: (c, opts) => { assert.equal(c, canvas); scene.theme = opts.theme; return scene; } });
    },
  };
  runInNewContext(source, {
    document, window, navigator: { connection }, console: { warn: (...args) => warnings.push(args) },
    requestAnimationFrame: (fn) => fn(), Promise,
    MutationObserver: class { constructor(fn) { themeChanged = fn; } observe() {} },
    IntersectionObserver: class { constructor(fn) { intersectionChanged = fn; } observe() {} },
  });
  return {
    scene, toggle, status, heroClasses, warnings,
    get loads() { return loads; },
    click: () => clicked(),
    theme: (value) => { root.dataset.theme = value; themeChanged(); },
    visible: (value) => intersectionChanged([{ isIntersecting: value }]),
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
test('offscreen and hidden states pause rendering and load only when visible', async () => {
  const app = start({ inView: false });
  await flush();
  assert.equal(app.loads, 0);
  app.visible(true);
  await flush();
  assert.equal(app.scene.running, true);
  app.hidden(true);
  assert.equal(app.scene.running, false);
  app.hidden(false);
  assert.equal(app.scene.running, true);
  app.visible(false);
  assert.equal(app.scene.running, false);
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
});
