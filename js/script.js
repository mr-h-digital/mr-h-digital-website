function toggleMenu() {
  const h = document.getElementById('hbg');
  const d = document.getElementById('drawer');
  if (!h || !d) return;
  h.classList.toggle('open');
  d.classList.toggle('open');
  const isOpen = d.classList.contains('open');
  d.inert = !isOpen;
  h.setAttribute('aria-expanded', String(isOpen));
  h.setAttribute('aria-label', isOpen ? 'Close navigation' : 'Open navigation');
  document.body.style.overflow = isOpen ? 'hidden' : '';
}

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && document.getElementById('drawer').classList.contains('open')) {
    toggleMenu();
    document.getElementById('hbg').focus();
  }
});
window.matchMedia('(max-width: 900px)').addEventListener('change', (event) => {
  if (!event.matches && document.getElementById('drawer').classList.contains('open')) toggleMenu();
});

function handleSubmit(e) {
  e.preventDefault();
  const btn = document.getElementById('submitBtn');
  const form = e.target;
  if (!btn || !form) return;

  const formData = new FormData(form);
  const name = (formData.get('name') || '').toString().trim();
  const phone = (formData.get('phone') || '').toString().trim();
  const email = (formData.get('email') || '').toString().trim();
  const project = (formData.get('project') || '').toString().trim();
  const details = (formData.get('details') || '').toString().trim();

  const message = [
    '🔥 MR. H DIGITAL — NEW PROJECT ENQUIRY',
    '━━━━━━━━━━━━━━━━━━━━',
    `👤 Name: ${name || 'Not provided'}`,
    `📱 Phone: ${phone || 'Not provided'}`,
    `✉️ Email: ${email || 'Not provided'}`,
    `🛠️ Project Type: ${project || 'Not specified'}`,
    '━━━━━━━━━━━━━━━━━━━━',
    '📝 Project Brief:',
    details || 'No additional details provided.',
    '━━━━━━━━━━━━━━━━━━━━',
    'Sent from mrhdigital.co.za'
  ].join('\n');

  const whatsappNumber = '27766871671';
  const whatsappUrl = `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(message)}`;

  btn.textContent = 'Opening WhatsApp...';
  btn.disabled = true;

  const popup = window.open(whatsappUrl, '_blank', 'noopener,noreferrer');
  if (!popup) {
    window.location.href = whatsappUrl;
  }

  btn.textContent = '✓ WhatsApp Ready!';
  btn.style.background = '#4CAF50';
  form.reset();

  setTimeout(() => {
    btn.textContent = 'Send Message →';
    btn.style.background = '';
    btn.disabled = false;
  }, 2200);
}

window.toggleMenu = toggleMenu;
window.handleSubmit = handleSubmit;

// The 3D logo journey and the progress rail.
// js/journey-layout.js decides where the logo goes for the current scroll
// position; js/journey-scene.js (three.js, loaded on demand) draws it on one
// fixed canvas. The rail works on its own, so it's there without 3D too.
function setupJourney() {
  const root = document.documentElement;
  const hero = document.querySelector('.hero');
  const canvas = document.getElementById('journey-canvas');
  const toggle = document.getElementById('hero-motion-toggle');
  const status = document.getElementById('hero-motion-status');
  const rail = document.querySelector('.journey-rail');
  if (!hero || !canvas || !toggle || !status) return;

  const railLinks = rail ? [...rail.querySelectorAll('a[data-rail]')] : [];
  const spots = [...document.querySelectorAll('[data-journey-pose]')];
  const maxScroll = () => Math.max(0, root.scrollHeight - window.innerHeight);
  let frameRequest = 0;
  let scene = null;

  /* ── Rail ── */
  // A section's dot sits where the marker will be once the section's top has
  // scrolled to 30% down the screen.
  function placeRail() {
    if (!rail) return;
    const max = maxScroll() || 1;
    railLinks.forEach((link) => {
      const section = document.getElementById(link.dataset.rail);
      if (!section) return;
      const top = section.getBoundingClientRect().top + window.scrollY;
      const at = Math.min(1, Math.max(0, (top - window.innerHeight * 0.3) / max));
      link.dataset.top = String(top);
      link.style.setProperty('--at', `${(at * 100).toFixed(2)}%`);
    });
  }

  function updateRail() {
    if (!rail) return;
    const max = maxScroll();
    const progress = max > 0 ? Math.min(1, window.scrollY / max) : 0;
    rail.style.setProperty('--progress', progress.toFixed(4));
    rail.classList.toggle('is-visible', window.scrollY > window.innerHeight * 0.5);
    let current = null;
    railLinks.forEach((link) => {
      const passed = window.scrollY + window.innerHeight * 0.3 + 2 >= Number(link.dataset.top || 0);
      link.classList.toggle('is-passed', passed);
      if (passed) current = link;
    });
    railLinks.forEach((link) => {
      if (link === current) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    });
  }

  function railGeometry() {
    if (!rail) return null;
    const r = rail.getBoundingClientRect();
    return r.width ? { x: r.left + r.width / 2, top: r.top, bottom: r.bottom } : null;
  }

  function journeyState() {
    return window.JourneyLayout.compute({
      viewportHeight: window.innerHeight,
      scrollY: window.scrollY,
      maxScroll: maxScroll(),
      spots: spots.map((el) => ({ pose: el.dataset.journeyPose, rect: el.getBoundingClientRect() })),
      rail: railGeometry(),
    });
  }

  function onScroll() {
    if (frameRequest) return;
    frameRequest = requestAnimationFrame(() => {
      frameRequest = 0;
      updateRail();
      if (scene) scene.setJourney(journeyState());
    });
  }

  function relayout() {
    placeRail();
    updateRail();
    if (scene) {
      scene.resize();
      scene.setJourney(journeyState());
    }
  }

  placeRail();
  updateRail();
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', relayout);
  window.addEventListener('load', relayout);
  if ('ResizeObserver' in window) new ResizeObserver(() => relayout()).observe(document.body);

  /* ── 3D scene ── */
  // Without WebGL the theme-matched poster simply stays in place.
  if (!(window.WebGLRenderingContext || window.WebGL2RenderingContext)) return;

  const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = window.matchMedia('(pointer: fine)');
  const connection = navigator.connection;
  const loadScene = window.loadJourneyScene || (() => import('./journey-scene.js'));
  let userChoice = null;
  let failureMessage = '';
  let loading = null;

  const theme = () => (root.dataset.theme === 'light' ? 'light' : 'dark');

  function enabled() {
    return userChoice === null
      ? !motionPreference.matches && !(connection && connection.saveData)
      : userChoice;
  }

  function shouldRun() {
    return enabled() && !document.hidden;
  }

  function fail(message, error) {
    userChoice = false;
    failureMessage = message;
    if (scene) scene.stop();
    console.warn(message, error);
    update();
  }

  function ensureScene() {
    if (scene || loading) return;
    loading = Promise.resolve()
      .then(loadScene)
      .then((module) => {
        scene = module.createJourneyScene(canvas, { theme: theme() });
        scene.setJourney(journeyState());
        hero.classList.add('has-3d');
        root.classList.add('has-journey');
        loading = null;
        update();
      })
      .catch((error) => {
        loading = null;
        scene = null;
        fail('The 3D animation could not load. You can retry; all website content remains available.', error);
      });
  }

  function update() {
    const on = enabled();
    toggle.textContent = failureMessage
      ? 'Retry 3D animation'
      : on ? 'Pause 3D animation' : 'Play 3D animation';
    status.textContent = failureMessage || (userChoice === null && !on
      ? '3D animation is off to respect your motion or data-saving preference.'
      : '');
    // The journey keeps its room in the layout once it's loaded, even when
    // paused; a still logo still follows the scroll.
    root.classList.toggle('journey-on', Boolean(scene) || (on && !failureMessage));
    if (!shouldRun()) {
      if (scene) scene.stop();
      return;
    }
    if (!scene) {
      ensureScene();
      return;
    }
    scene.start();
  }

  toggle.addEventListener('click', () => {
    userChoice = failureMessage ? true : !enabled();
    failureMessage = '';
    update();
  });
  function preferenceChanged() {
    userChoice = null;
    update();
  }
  motionPreference.addEventListener('change', preferenceChanged);
  if (connection && connection.addEventListener) connection.addEventListener('change', preferenceChanged);
  document.addEventListener('visibilitychange', update);
  new MutationObserver(() => { if (scene) { scene.setTheme(theme()); scene.renderStill(); } })
    .observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  hero.addEventListener('pointermove', (event) => {
    if (!scene || !finePointer.matches) return;
    scene.setPointer(event.clientX / window.innerWidth - 0.5, event.clientY / window.innerHeight - 0.5);
  });
  hero.addEventListener('pointerleave', () => { if (scene) scene.setPointer(0, 0); });
  toggle.hidden = false;
  update();
}

setupJourney();
