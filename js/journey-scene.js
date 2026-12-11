// The 3D logo journey.
// One Mr. H Digital logo (phone, H and </>), traced from
// images/logo-mrh-digital.png into js/logo-shape.js, travels the whole page on
// a fixed canvas behind the content and changes to match each section:
//   hero     – sketched in, then solid, orbited by a ring
//   (between sections it docks into the progress rail as a small marker)
//   split    – splits into six pieces, one per service
//   frame    – the pieces frame Lee's photo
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
const COLS = 2;
const ROWS = 3;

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
  const glyphShapes = LOGO.filter((s) => s.level > 0).map((s) => toShape(s.outer));
  const body = new THREE.ExtrudeGeometry(bodyShapes, { depth: BODY_DEPTH, ...bevel });
  body.translate(0, 0, -BODY_DEPTH / 2);
  const glyphs = new THREE.ExtrudeGeometry(glyphShapes, { depth: BODY_DEPTH * 0.7, ...bevel });
  glyphs.translate(0, 0, -BODY_DEPTH / 2 + BODY_DEPTH * 0.45);
  const plate = new THREE.ShapeGeometry(LOGO.filter((s) => s.level === 0).map((s) => toShape(s.outer)));
  plate.translate(0, 0, -BODY_DEPTH * 0.2);
  return { body, glyphs, plate, bodyEdges: new THREE.EdgesGeometry(body, 25), glyphEdges: new THREE.EdgesGeometry(glyphs, 25) };
}

// The logo is cut into a 2 × 3 grid of tiles with clipping planes, so it can
// come apart and go back together without any seams when whole.
function tileBounds(i) {
  const c = i % COLS;
  const r = Math.floor(i / COLS);
  const w = 3 / COLS;
  const h = LOGO_HEIGHT / ROWS;
  const x0 = -1.5 + c * w;
  const y1 = 2 - r * h;
  return { c, r, x0, x1: x0 + w, y0: y1 - h, y1, cx: x0 + w / 2, cy: y1 - h / 2 };
}

// Six services: the tiles line up 3 across and 2 down, like the service cards.
function splitTarget(i) {
  const col = i % 3;
  const row = Math.floor(i / 3);
  return { x: (col - 1) * 2.35, y: (0.5 - row) * 2.6, col };
}

export function createJourneyScene(canvas, { theme = 'dark' } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.localClippingEnabled = true;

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

  // The logo, as six clipped tiles
  const logo = buildLogo();
  const root = new THREE.Group();
  scene.add(root);
  const solidBase = new THREE.MeshPhysicalMaterial({
    color: PALETTE.dark.accent, metalness: 0.15, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.2,
    transparent: true, opacity: 0, emissive: PALETTE.dark.accent, emissiveIntensity: 0.08, side: THREE.DoubleSide,
  });
  const plateBase = new THREE.MeshStandardMaterial({
    color: PALETTE.dark.plate, metalness: 0.4, roughness: 0.35, transparent: true, opacity: 0, side: THREE.DoubleSide,
  });
  const edgeBase = new THREE.LineBasicMaterial({ color: PALETTE.dark.edge, transparent: true, opacity: 0 });
  const tiles = [];
  for (let i = 0; i < COLS * ROWS; i += 1) {
    const b = tileBounds(i);
    const eps = 0.0005;
    const local = [
      new THREE.Plane(new THREE.Vector3(1, 0, 0), -(b.x0 - eps)),
      new THREE.Plane(new THREE.Vector3(-1, 0, 0), b.x1 + eps),
      new THREE.Plane(new THREE.Vector3(0, 1, 0), -(b.y0 - eps)),
      new THREE.Plane(new THREE.Vector3(0, -1, 0), b.y1 + eps),
    ];
    const world = local.map((p) => p.clone());
    const solid = solidBase.clone();
    const plate = plateBase.clone();
    const edge = edgeBase.clone();
    [solid, plate, edge].forEach((m) => { m.clippingPlanes = world; });
    const tile = new THREE.Group();     // moves and turns around the tile's own centre
    const inner = new THREE.Group();    // holds the logo in its original coordinates
    inner.position.set(-b.cx, -b.cy, 0);
    inner.add(new THREE.Mesh(logo.body, solid), new THREE.Mesh(logo.glyphs, solid), new THREE.Mesh(logo.plate, plate),
      new THREE.LineSegments(logo.bodyEdges, edge), new THREE.LineSegments(logo.glyphEdges, edge));
    tile.add(inner);
    root.add(tile);
    tiles.push({ ...b, tile, inner, local, world, solid, plate, edge });
  }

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
    tiles.forEach((t) => {
      t.solid.color.setHex(p.accent);
      t.solid.emissive.setHex(p.accent);
      t.plate.color.setHex(p.plate);
      t.edge.color.setHex(p.edge);
    });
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
    const base = { x: cx, y: cy, size: 160, rotY: 0, rotX: 0, ring: 0, ringFace: 0, split: 0, frame: 0, frameW: 2, frameH: 2, hero: 0 };
    switch (primary.pose) {
      case 'hero':
        return { ...base,
          size: mobile ? Math.min(r.height * 0.62, 190) : Math.min(height * 0.38, width * 0.24, 380),
          rotY: -0.38 + Math.sin(time * 0.00035) * 0.3 + pointerX * 0.25,
          rotX: 0.08 + pointerY * 0.15,
          x: cx + pointerX * 18, y: cy + Math.sin(time * 0.0009) * 8 + pointerY * 12,
          ring: 0.45, hero: 1 };
      case 'split': {
        const unit = Math.min(r.width / 6.8, r.height / 5.3);
        return { ...base, size: unit * LOGO_HEIGHT, rotY: Math.sin(time * 0.0004) * 0.12, rotX: 0.05, split: 1 };
      }
      case 'frame': {
        // Tiles sit on the photo's corners and sides, half on and half off.
        const unit = r.height * 0.13;
        return { ...base, size: unit * LOGO_HEIGHT, frame: 1,
          frameW: Math.max(0.5, r.width / 2 / unit - 0.45), frameH: Math.max(0.5, r.height / 2 / unit - 0.5) };
      }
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
    if (!pose) return { ...rail, ring: 0, ringFace: 0, split: 0, frame: 0, frameW: 2, frameH: 2, hero: 0 };
    return {
      x: lerp(rail.x, pose.x, w), y: lerp(rail.y, pose.y, w), size: lerp(rail.size, pose.size, w),
      rotY: lerp(rail.rotY, pose.rotY, w), rotX: lerp(rail.rotX, pose.rotX, w),
      opacity: lerp(rail.opacity, 1, w),
      ring: pose.ring * w, ringFace: pose.ringFace * w, split: pose.split * w, frame: pose.frame * w,
      frameW: pose.frameW, frameH: pose.frameH, hero: pose.hero * w,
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

    tiles.forEach((t, i) => {
      const st = splitTarget(i);
      const fx = (t.c === 0 ? -1 : 1) * s.frameW;
      const fy = (1 - t.r) * s.frameH;
      const bob = Math.sin(time * 0.0012 + i * 1.7);
      t.tile.position.set(
        t.cx + (st.x - t.cx) * s.split + (fx - t.cx) * s.frame,
        t.cy + (st.y - t.cy) * s.split + (fy - t.cy) * s.frame + bob * 0.08 * s.split,
        (Math.cos(i * 2.1) * 0.6) * s.split,
      );
      t.tile.rotation.set(
        Math.sin(time * 0.0008 + i * 2) * 0.12 * s.split,
        (st.col - 1) * 0.45 * s.split + Math.sin(time * 0.001 + i) * 0.15 * s.split + (t.c === 0 ? 0.45 : -0.45) * s.frame,
        (t.c === 0 ? 0.12 : -0.12) * s.frame,
      );
      t.solid.opacity = solidAmount;
      t.plate.opacity = solidAmount;
      t.edge.opacity = edgeAmount;
    });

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

    root.updateMatrixWorld(true);
    tiles.forEach((t) => {
      t.world.forEach((plane, k) => plane.copy(t.local[k]).applyMatrix4(t.inner.matrixWorld));
    });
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
