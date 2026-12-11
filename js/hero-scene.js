// Hero 3D scene: "brand to build".
// The Mr. H Digital logo (phone, H and </>), traced from
// images/logo-mrh-digital.png into js/logo-shape.js, is sketched in as a
// wireframe, becomes a solid object, and turns back into a blueprint as the
// visitor scrolls past the hero.
// Loaded on demand by setupHeroScene() in script.js; never loaded when motion
// or data-saving preferences say no.
import * as THREE from './vendor/three.module.min.js';
import LOGO from './logo-shape.js';

const PALETTE = {
  dark: { accent: 0xaadb1e, edge: 0xc9f05a, fog: 0x15181c, particles: 0xd7ee9a },
  light: { accent: 0xa2d01b, edge: 0x496500, fog: 0xeeefe8, particles: 0x496500 },
};

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const ease = (t) => 1 - Math.pow(1 - t, 3);

const toShape = (outer, holes = []) => {
  const shape = new THREE.Shape(outer.map(([x, y]) => new THREE.Vector2(x, y)));
  holes.forEach((h) => shape.holes.push(new THREE.Path(h.map(([x, y]) => new THREE.Vector2(x, y)))));
  return shape;
};

// Phone body with the H, speaker slots and code panels recessed into it,
// the < > glyphs standing proud of the panels, and a dark backplate so the
// recesses read as engraved. The logo is 4 units tall, centred on the origin.
const BODY_DEPTH = 0.5;
function buildLogo() {
  const bevel = { bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.035, bevelSegments: 3, curveSegments: 1 };
  const bodyShapes = LOGO.filter((s) => s.level === 0).map((s) => toShape(s.outer, s.holes));
  const glyphShapes = LOGO.filter((s) => s.level > 0).map((s) => toShape(s.outer));
  const body = new THREE.ExtrudeGeometry(bodyShapes, { depth: BODY_DEPTH, ...bevel });
  body.translate(0, 0, -BODY_DEPTH / 2);
  const glyphs = new THREE.ExtrudeGeometry(glyphShapes, { depth: BODY_DEPTH * 0.7, ...bevel });
  glyphs.translate(0, 0, -BODY_DEPTH / 2 + BODY_DEPTH * 0.45);
  const plate = new THREE.ShapeGeometry(LOGO.filter((s) => s.level === 0).map((s) => toShape(s.outer)));
  plate.translate(0, 0, -BODY_DEPTH * 0.2);
  return { body, glyphs, plate };
}

export function createHeroScene(canvas, { theme = 'dark' } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(PALETTE.dark.fog, 14, 34);
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
  camera.position.set(0, 0.4, 14);

  // Lights
  scene.add(new THREE.HemisphereLight(0xffffff, 0x20242a, 1.3));
  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(5, 6, 8);
  scene.add(key);
  const rim = new THREE.PointLight(0xaadb1e, 60, 30);
  rim.position.set(-5, -2, -3);
  scene.add(rim);

  // The logo: solid parts plus their wireframe "sketch"
  const group = new THREE.Group();
  scene.add(group);
  const logo = buildLogo();
  const solidMat = new THREE.MeshPhysicalMaterial({
    color: PALETTE.dark.accent, metalness: 0.15, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.2,
    transparent: true, opacity: 0, emissive: PALETTE.dark.accent, emissiveIntensity: 0.08,
  });
  const plateMat = new THREE.MeshStandardMaterial({
    color: 0x15181c, metalness: 0.4, roughness: 0.35, transparent: true, opacity: 0, side: THREE.DoubleSide,
  });
  const solid = new THREE.Group();
  solid.add(new THREE.Mesh(logo.body, solidMat), new THREE.Mesh(logo.glyphs, solidMat), new THREE.Mesh(logo.plate, plateMat));
  group.add(solid);
  const edgeMat = new THREE.LineBasicMaterial({ color: PALETTE.dark.edge, transparent: true, opacity: 0 });
  const edges = new THREE.Group();
  edges.add(new THREE.LineSegments(new THREE.EdgesGeometry(logo.body, 25), edgeMat),
    new THREE.LineSegments(new THREE.EdgesGeometry(logo.glyphs, 25), edgeMat));
  edges.scale.setScalar(1.002);
  group.add(edges);

  // Orbit ring with three "products" travelling around the mark
  const ringMat = new THREE.MeshBasicMaterial({ color: PALETTE.dark.accent, transparent: true, opacity: 0.45 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(3.6, 0.012, 8, 200), ringMat);
  ring.rotation.set(Math.PI / 2.25, 0.25, 0);
  group.add(ring);
  const moons = [0, 1, 2].map((i) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(i === 0 ? 0.16 : 0.1, 24, 16),
      new THREE.MeshStandardMaterial({ color: PALETTE.dark.accent, emissive: PALETTE.dark.accent, emissiveIntensity: 0.6 }));
    ring.add(m);
    return m;
  });

  // Blueprint floor grid (the old CSS grid, now in perspective)
  const grid = new THREE.GridHelper(60, 60, PALETTE.dark.accent, PALETTE.dark.accent);
  grid.position.y = -3.6;
  grid.material.transparent = true;
  grid.material.opacity = 0.12;
  scene.add(grid);

  // Particle field
  const count = 700;
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    const r = 7 + Math.random() * 16;
    const a = Math.random() * Math.PI * 2;
    const b = Math.acos(2 * Math.random() - 1);
    positions.set([r * Math.sin(b) * Math.cos(a), r * Math.cos(b) * 0.6, r * Math.sin(b) * Math.sin(a) - 4], i * 3);
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const pMat = new THREE.PointsMaterial({ color: PALETTE.dark.particles, size: 0.05, transparent: true, opacity: 0.6, sizeAttenuation: true });
  const particles = new THREE.Points(pGeo, pMat);
  scene.add(particles);

  // State
  let width = 0;
  let height = 0;
  let layout = { x: 3.2, y: 0, scale: 1 };
  let scroll = 0;
  let pointerX = 0;
  let pointerY = 0;
  let frame = 0;
  let running = false;
  let introStart = -1;
  let last = 0;
  let elapsed = 0;

  function setTheme(name) {
    const p = PALETTE[name] || PALETTE.dark;
    solidMat.color.setHex(p.accent);
    solidMat.emissive.setHex(p.accent);
    edgeMat.color.setHex(p.edge);
    ringMat.color.setHex(p.accent);
    moons.forEach((m) => { m.material.color.setHex(p.accent); m.material.emissive.setHex(p.accent); });
    grid.material.color.setHex(p.accent);
    pMat.color.setHex(p.particles);
    rim.color.setHex(p.accent);
    scene.fog.color.setHex(p.fog);
    pMat.blending = name === 'light' ? THREE.NormalBlending : THREE.AdditiveBlending;
    pMat.needsUpdate = true;
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    width = Math.max(1, Math.round(rect.width));
    height = Math.max(1, Math.round(rect.height));
    const mobile = width < 900;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 2));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    // Place and size the mark in screen pixels, then convert to world units.
    const halfH = Math.tan((camera.fov * Math.PI) / 360) * camera.position.z;
    const halfW = halfH * camera.aspect;
    let px; let py; let markPx;
    if (mobile) {
      const pad = Math.max(height * 0.42, 300);
      px = width / 2;
      py = 64 + (pad - 64) / 2;
      markPx = Math.min(height * 0.2, (pad - 64) * 0.62, 190);
    } else {
      px = width * (width >= 1100 ? 0.82 : 0.86);
      py = height * 0.52;
      markPx = Math.min(height * 0.38, width * 0.24, 380);
    }
    layout = {
      x: (px / width * 2 - 1) * halfW,
      y: (1 - py / height * 2) * halfH,
      scale: (markPx * 2 * halfH) / (4 * height),
    };
  }

  function draw(time) {
    const intro = introStart < 0 ? 1 : clamp01((time - introStart) / 2600);
    const build = ease(intro);
    const s = ease(clamp01(scroll));

    // Sketch first, then fill in; scrolling away returns it to a blueprint.
    const solidAmount = build * (1 - s);
    solidMat.opacity = solidAmount;
    plateMat.opacity = solidAmount;
    solid.visible = solidAmount > 0.01;
    edgeMat.opacity = Math.min(1, ease(clamp01(intro * 2.2))) * (0.35 + 0.65 * (1 - solidAmount));
    ringMat.opacity = 0.45 * build * (1 - s * 0.6);

    group.position.set(
      layout.x - s * layout.x * 0.4 + pointerX * 0.35 * layout.scale,
      layout.y + (Math.sin(time * 0.0009) * 0.12 + s * 1.6 - pointerY * 0.25) * layout.scale,
      -s * 6,
    );
    group.scale.setScalar(layout.scale * (0.85 + 0.15 * build));
    group.rotation.y = -0.38 + Math.sin(time * 0.00035) * 0.3 + (1 - build) * -1.2 + s * 2.4 + pointerX * 0.25;
    group.rotation.x = 0.08 + pointerY * 0.15 + s * 0.5;
    ring.rotation.z = time * 0.00025;
    moons.forEach((m, i) => {
      const a = time * 0.0006 + (i * Math.PI * 2) / 3;
      m.position.set(Math.cos(a) * 3.6, Math.sin(a) * 3.6, 0);
    });
    particles.rotation.y = time * 0.00003 + s * 0.6;
    grid.position.z = ((time * 0.0012) % 1) + s * 4;
    camera.position.y = 0.4 - s * 0.8;
    camera.lookAt(0, s * 0.5, 0);
    renderer.render(scene, camera);
  }

  function loop(now) {
    if (!running) return;
    elapsed += Math.min(now - last, 50);
    last = now;
    if (introStart < 0) introStart = elapsed;
    draw(elapsed);
    frame = requestAnimationFrame(loop);
  }

  function start() {
    if (running) return;
    running = true;
    last = performance.now();
    frame = requestAnimationFrame(loop);
  }

  function stop() {
    running = false;
    cancelAnimationFrame(frame);
  }

  // A single finished frame, for reduced motion or when paused.
  function renderStill() {
    draw(elapsed);
  }

  function setScroll(value) {
    scroll = clamp01(value);
    if (!running) renderStill();
  }

  function setPointer(x, y) {
    pointerX = x;
    pointerY = y;
  }

  function dispose() {
    stop();
    renderer.dispose();
  }

  setTheme(theme);
  resize();
  return { start, stop, resize, setTheme, setScroll, setPointer, renderStill, dispose };
}
