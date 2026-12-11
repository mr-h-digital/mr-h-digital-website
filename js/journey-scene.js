// The 3D logo journey.
// One Mr. H Digital logo (phone, H and </>), traced from
// images/logo-mrh-digital.png into js/logo-shape.js, travels the whole page on
// a fixed canvas behind the content and changes to match each section:
//   hero     – sketched in, then solid, orbited by a ring
//   (between sections it docks into the progress rail as a small marker)
//   split    – turns three-quarters and pulls apart into its layers
//              (backplate, phone body, < and >), like a build blueprint
//   ring     – small again, with the ring facing you and three "plans" on it
//   face     – rebuilt and turned to face you at "Let's build"
// Where the logo goes is decided by js/journey-layout.js from the page layout;
// this module only draws it. Loaded on demand by setupJourney() in script.js,
// and never when motion or data-saving preferences say no.
import * as THREE from './vendor/three.module.min.js';
import LOGO from './logo-shape.js';

const PALETTE = {
  dark: { accent: 0xaadb1e, edge: 0xc9f05a, fog: 0x15181c, particles: 0xd7ee9a, plate: 0x15181c },
  light: { accent: 0xa2d01b, edge: 0x496500, fog: 0xeeefe8, particles: 0x496500, plate: 0x24292e },
};

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const ease = (t) => 1 - Math.pow(1 - t, 3);
const lerp = (a, b, t) => a + (b - a) * t;

const LOGO_HEIGHT = 4; // the traced logo is 3 × 4 units, centred on the origin
const RAIL_SIZE = 46;  // logo height in px when it's the rail marker

const toShape = (outer, holes = []) => {
  const shape = new THREE.Shape(outer.map(([x, y]) => new THREE.Vector2(x, y)));
  holes.forEach((h) => shape.holes.push(new THREE.Path(h.map(([x, y]) => new THREE.Vector2(x, y)))));
  return shape;
};

// Phone body with the H, speaker slots and code panels recessed into it,
// the < > glyphs standing proud of the panels, and a dark backplate so the
// recesses read as engraved.
const BODY_DEPTH = 0.5;
function buildLogo() {
  const bevel = { bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.035, bevelSegments: 3, curveSegments: 1 };
  const bodyShapes = LOGO.filter((s) => s.level === 0).map((s) => toShape(s.outer, s.holes));
  const body = new THREE.ExtrudeGeometry(bodyShapes, { depth: BODY_DEPTH, ...bevel });
  body.translate(0, 0, -BODY_DEPTH / 2);
  const glyphs = LOGO.filter((s) => s.level > 0).map((s) => {
    const g = new THREE.ExtrudeGeometry([toShape(s.outer)], { depth: BODY_DEPTH * 0.7, ...bevel });
    g.translate(0, 0, -BODY_DEPTH / 2 + BODY_DEPTH * 0.45);
    return g;
  });
  const plate = new THREE.ShapeGeometry(LOGO.filter((s) => s.level === 0).map((s) => toShape(s.outer)));
  plate.translate(0, 0, -BODY_DEPTH * 0.2);
  return { body, glyphs, plate };
}

export function createJourneyScene(canvas, { theme = 'dark' } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
  camera.position.set(0, 0, 14);
  camera.lookAt(0, 0, 0);

  scene.add(new THREE.HemisphereLight(0xffffff, 0x20242a, 1.3));
  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(5, 6, 8);
  scene.add(key);
  const rim = new THREE.PointLight(0xaadb1e, 60, 30);
  rim.position.set(-5, -2, -3);
  scene.add(rim);

  // The logo, as whole parts that can separate into layers
  const logo = buildLogo();
  const root = new THREE.Group();
  scene.add(root);
  const solid = new THREE.MeshPhysicalMaterial({
    color: PALETTE.dark.accent, metalness: 0.15, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.2,
    transparent: true, opacity: 0, emissive: PALETTE.dark.accent, emissiveIntensity: 0.08,
  });
  const plateMat = new THREE.MeshStandardMaterial({
    color: PALETTE.dark.plate, metalness: 0.4, roughness: 0.35, transparent: true, opacity: 0, side: THREE.DoubleSide,
  });
  const edge = new THREE.LineBasicMaterial({ color: PALETTE.dark.edge, transparent: true, opacity: 0 });
  const part = (geometry, material, withEdges = true) => {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(geometry, material));
    if (withEdges) g.add(new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 25), edge));
    root.add(g);
    return g;
  };
  const plate = part(logo.plate, plateMat);
  const body = part(logo.body, solid);
  const glyphs = logo.glyphs.map((g) => part(g, solid));

  // Orbit ring with three "products" (later, three plans) travelling around the mark
  const ringMat = new THREE.MeshBasicMaterial({ color: PALETTE.dark.accent, transparent: true, opacity: 0 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(3.6, 0.012, 8, 200), ringMat);
  root.add(ring);
  const moons = [0, 1, 2].map((i) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(i === 1 ? 0.16 : 0.11, 24, 16),
      new THREE.MeshStandardMaterial({ color: PALETTE.dark.accent, emissive: PALETTE.dark.accent, emissiveIntensity: 0.6, transparent: true }));
    ring.add(m);
    return m;
  });

  // Blueprint floor grid, hero only
  const grid = new THREE.GridHelper(60, 60, PALETTE.dark.accent, PALETTE.dark.accent);
  grid.position.y = -3.6;
  grid.material.transparent = true;
  grid.material.opacity = 0;
  scene.add(grid);

  // A light particle field that drifts as you scroll
  const count = 600;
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
  let width = 1;
  let height = 1;
  let mobile = false;
  let journey = { primary: null, rail: null, progress: 0 };
  let pointerX = 0;
  let pointerY = 0;
  let frame = 0;
  let running = false;
  let introStart = -1;
  let last = 0;
  let elapsed = 0;
  let current = null; // smoothed pose

  function setTheme(name) {
    const p = PALETTE[name] || PALETTE.dark;
    solid.color.setHex(p.accent);
    solid.emissive.setHex(p.accent);
    plateMat.color.setHex(p.plate);
    edge.color.setHex(p.edge);
    ringMat.color.setHex(p.accent);
    moons.forEach((m) => { m.material.color.setHex(p.accent); m.material.emissive.setHex(p.accent); });
    grid.material.color.setHex(p.accent);
    pMat.color.setHex(p.particles);
    rim.color.setHex(p.accent);
    pMat.blending = name === 'light' ? THREE.NormalBlending : THREE.AdditiveBlending;
    pMat.needsUpdate = true;
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    width = Math.max(1, Math.round(rect.width));
    height = Math.max(1, Math.round(rect.height));
    mobile = width < 900;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 2));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }

  // The pose each kind of spot asks for, in screen pixels.
  function posePose(primary, time) {
    const r = primary.rect;
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const base = { x: cx, y: cy, size: 160, rotY: 0, rotX: 0, ring: 0, ringFace: 0, split: 0, hero: 0 };
    switch (primary.pose) {
      case 'hero':
        return { ...base,
          size: mobile ? Math.min(r.height * 0.62, 190) : Math.min(height * 0.38, width * 0.24, 380),
          rotY: -0.38 + Math.sin(time * 0.00035) * 0.3 + pointerX * 0.25,
          rotX: 0.08 + pointerY * 0.15,
          x: cx + pointerX * 18, y: cy + Math.sin(time * 0.0009) * 8 + pointerY * 12,
          ring: 0.45, hero: 1 };
      case 'split':
        // Three-quarter view so the layers read as depth, swaying gently.
        return { ...base, size: Math.min(r.height * 0.8, r.width * 0.5, 260),
          rotY: -0.55 + Math.sin(time * 0.0004) * 0.12, rotX: 0.22, split: 1 };
      case 'ring':
        return { ...base, size: Math.min(r.height * 0.42, r.width * 0.2, 130),
          rotY: time * 0.0005, ring: 0.6, ringFace: 1 };
      case 'face':
        return { ...base, size: Math.min(r.height * 0.78, r.width * 0.45, 230),
          rotY: Math.sin(time * 0.0006) * 0.14, rotX: Math.sin(time * 0.0005) * 0.05, ring: 0.3 };
      default:
        return base;
    }
  }

  function targetPose(time) {
    const p = journey.primary;
    const w = p ? ease(p.weight) : 0;
    const pose = p ? posePose(p, time) : null;
    let rail;
    if (journey.rail) {
      rail = { x: journey.rail.x, y: journey.rail.y, size: RAIL_SIZE, rotY: journey.progress * Math.PI * 6, rotX: 0, opacity: 1 };
    } else if (pose) {
      // No rail on phones: the logo shrinks away where it was.
      rail = { x: pose.x, y: pose.y, size: pose.size * 0.3, rotY: pose.rotY + 1.2, rotX: 0, opacity: 0 };
    } else {
      rail = { x: width / 2, y: height / 2, size: 40, rotY: 0, rotX: 0, opacity: 0 };
    }
    if (!pose) return { ...rail, ring: 0, ringFace: 0, split: 0, hero: 0 };
    return {
      x: lerp(rail.x, pose.x, w), y: lerp(rail.y, pose.y, w), size: lerp(rail.size, pose.size, w),
      rotY: lerp(rail.rotY, pose.rotY, w), rotX: lerp(rail.rotX, pose.rotX, w),
      opacity: lerp(rail.opacity, 1, w),
      ring: pose.ring * w, ringFace: pose.ringFace * w, split: pose.split * w, hero: pose.hero * w,
    };
  }

  function smooth(target, dt) {
    if (!current || dt <= 0) { current = { ...target }; return; }
    const k = 1 - Math.exp(-dt * 0.009);
    Object.keys(target).forEach((key) => { current[key] += (target[key] - current[key]) * k; });
  }

  function draw(time, dt) {
    const intro = introStart < 0 ? 1 : clamp01((time - introStart) / 2600);
    const build = ease(intro);
    smooth(targetPose(time), dt);
    const s = current;

    // Screen pixels → world units on the z = 0 plane.
    const halfH = Math.tan((camera.fov * Math.PI) / 360) * camera.position.z;
    const halfW = halfH * camera.aspect;
    const perPx = (2 * halfH) / height;
    root.position.set((s.x / width * 2 - 1) * halfW, (1 - s.y / height * 2) * halfH, 0);
    root.scale.setScalar(Math.max(0.0001, (s.size * perPx) / LOGO_HEIGHT * (0.85 + 0.15 * lerp(1, build, s.hero))));
    root.rotation.y = s.rotY + (1 - build) * -1.2 * s.hero;
    root.rotation.x = s.rotX;
    root.visible = s.opacity > 0.01;

    // Sketch first, then fill in (hero intro only).
    const solidAmount = lerp(1, build, s.hero) * s.opacity;
    const edgeAmount = (s.hero > 0.01 ? Math.min(1, ease(clamp01(intro * 2.2))) * (0.35 + 0.65 * (1 - build)) : 0.3) * s.opacity;

    // Layers: backplate behind, body in the middle, < and > out in front.
    const spread = s.split * (1 + Math.sin(time * 0.0011) * 0.12);
    plate.position.set(0, 0, -1.25 * spread);
    body.position.set(0, 0, 0);
    glyphs.forEach((g, i) => {
      g.position.set(0, 0.1 * spread, 1.15 * spread);
    });
    solid.opacity = solidAmount;
    plateMat.opacity = solidAmount;
    edge.opacity = Math.max(edgeAmount, 0.75 * s.split * s.opacity);

    ringMat.opacity = s.ring * build;
    moons.forEach((m) => { m.material.opacity = Math.min(1, s.ring * 2) * build; m.visible = s.ring > 0.02; });
    ring.visible = s.ring > 0.01;
    ring.rotation.set(lerp(Math.PI / 2.25, 0, s.ringFace), lerp(0.25, 0, s.ringFace), time * 0.00025);
    moons.forEach((m, i) => {
      const a = time * 0.0006 * (1 - s.ringFace * 0.6) + (i * Math.PI * 2) / 3;
      m.position.set(Math.cos(a) * 3.6, Math.sin(a) * 3.6, 0);
    });

    grid.material.opacity = 0.12 * s.hero * build;
    grid.visible = s.hero > 0.01;
    grid.position.z = (time * 0.0012) % 1;
    pMat.opacity = 0.6 * (0.3 + 0.7 * s.hero);
    particles.rotation.y = time * 0.00003 + journey.progress * 1.2;
    particles.position.y = journey.progress * 3;

    renderer.render(scene, camera);
  }

  function loop(now) {
    if (!running) return;
    const dt = Math.min(now - last, 50);
    elapsed += dt;
    last = now;
    if (introStart < 0) introStart = elapsed;
    draw(elapsed, dt);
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

  // A finished frame that jumps straight to the pose: reduced motion or paused.
  function renderStill() {
    current = null;
    draw(elapsed, 0);
  }

  function setJourney(state) {
    journey = state;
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
  return { start, stop, resize, setTheme, setJourney, setPointer, renderStill, dispose };
}
