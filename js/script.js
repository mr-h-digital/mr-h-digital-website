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

function setupHeroScene() {
  const hero = document.querySelector('.hero');
  const canvas = document.getElementById('hero-canvas');
  const toggle = document.getElementById('hero-motion-toggle');
  const status = document.getElementById('hero-motion-status');
  if (!hero || !canvas || !toggle || !status) return;

  // Without WebGL the theme-matched poster simply stays in place.
  if (!(window.WebGLRenderingContext || window.WebGL2RenderingContext)) return;

  const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = window.matchMedia('(pointer: fine)');
  const connection = navigator.connection;
  const loadScene = window.loadHeroScene || (() => import('./hero-scene.js'));
  const initialBounds = hero.getBoundingClientRect();
  let inView = initialBounds.bottom > 0 && initialBounds.top < window.innerHeight;
  let userChoice = null;
  let failureMessage = '';
  let scene = null;
  let loading = null;
  let scrollFrame = 0;

  const theme = () => (document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');

  function enabled() {
    return userChoice === null
      ? !motionPreference.matches && !(connection && connection.saveData)
      : userChoice;
  }

  function shouldRun() {
    return enabled() && inView && !document.hidden;
  }

  function fail(message, error) {
    userChoice = false;
    failureMessage = message;
    if (scene) scene.stop();
    console.warn(message, error);
    update();
  }

  function heroProgress() {
    const rect = hero.getBoundingClientRect();
    return Math.min(1, Math.max(0, -rect.top / Math.max(1, rect.height)));
  }

  function ensureScene() {
    if (scene || loading) return;
    loading = Promise.resolve()
      .then(loadScene)
      .then((module) => {
        scene = module.createHeroScene(canvas, { theme: theme() });
        scene.setScroll(heroProgress());
        hero.classList.add('has-3d');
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
    .observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      update();
    }).observe(hero);
  }
  window.addEventListener('scroll', () => {
    if (!scene || !inView || scrollFrame) return;
    scrollFrame = requestAnimationFrame(() => {
      scrollFrame = 0;
      scene.setScroll(heroProgress());
    });
  }, { passive: true });
  window.addEventListener('resize', () => {
    if (!scene) return;
    scene.resize();
    scene.renderStill();
  });
  hero.addEventListener('pointermove', (event) => {
    if (!scene || !finePointer.matches) return;
    scene.setPointer(event.clientX / window.innerWidth - 0.5, event.clientY / window.innerHeight - 0.5);
  });
  toggle.hidden = false;
  update();
}

setupHeroScene();
