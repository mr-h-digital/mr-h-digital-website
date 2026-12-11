// Scroll and pointer motion for the homepage (no dependencies).
// - Real scroll reveals for .fade-up
// - Scroll-linked 3D for the showroom screens (writes --p, 0 → 1)
// - Cursor tilt on service cards, stat count-up, scroll-velocity marquee
// Everything here is skipped when the visitor prefers reduced motion,
// except reveals, which then show immediately.
(function () {
  const root = document.documentElement;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
  const clamp01 = (v) => Math.min(1, Math.max(0, v));

  /* ── Reveals ── */
  const reveals = [...document.querySelectorAll('.fade-up')];
  if (reduced.matches || !('IntersectionObserver' in window)) {
    reveals.forEach((el) => el.classList.add('visible'));
  } else {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('visible');
        io.unobserve(entry.target);
      });
    }, { rootMargin: '0px 0px -12% 0px', threshold: 0.08 });
    reveals.forEach((el) => io.observe(el));
  }

  if (reduced.matches) return;
  root.classList.add('motion-3d');

  /* ── Scroll-linked 3D ── */
  // Progress is 0 when the element's top enters the bottom of the viewport and
  // 1 once it has risen to 35% from the top.
  const tracked = [...document.querySelectorAll('.preview-composition, .ecosystem-panel .browser-frame, .audex-display')];
  const visible = new Set();
  const marquee = document.querySelector('.marquee-inner');
  const marqueeAnim = marquee && marquee.getAnimations ? marquee.getAnimations()[0] : null;
  let lastY = window.scrollY;
  let velocity = 0;
  let ticking = false;

  function measure() {
    const vh = window.innerHeight;
    visible.forEach((el) => {
      const top = el.getBoundingClientRect().top;
      const p = clamp01((vh - top) / (vh * 0.65));
      el.style.setProperty('--p', p.toFixed(3));
      if (el.classList.contains('audex-display')) {
        el.classList.toggle('step-1', p > 0.45);
        el.classList.toggle('step-2', p > 0.65);
        el.classList.toggle('step-3', p > 0.85);
      }
    });
  }

  function frame() {
    ticking = false;
    measure();
    // Marquee: scrolling speeds it up and scrolling up reverses it; it eases back.
    if (marqueeAnim) {
      const y = window.scrollY;
      velocity = velocity * 0.85 + (y - lastY) * 0.15;
      lastY = y;
      const rate = 1 + Math.max(-5, Math.min(5, velocity * 0.12));
      marqueeAnim.playbackRate = Math.abs(rate) < 0.25 ? (velocity < 0 ? -0.25 : 0.25) : rate;
      if (Math.abs(velocity) > 0.05) request();
      else marqueeAnim.playbackRate = 1;
    }
  }
  function request() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(frame);
  }

  if ('IntersectionObserver' in window) {
    const watcher = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) visible.add(entry.target);
        else visible.delete(entry.target);
      });
      request();
    }, { rootMargin: '10% 0px' });
    tracked.forEach((el) => watcher.observe(el));
  }
  window.addEventListener('scroll', request, { passive: true });
  window.addEventListener('resize', request);

  /* ── Service card tilt ── */
  if (finePointer.matches) {
    document.querySelectorAll('.service-card').forEach((card) => {
      card.addEventListener('pointermove', (event) => {
        const r = card.getBoundingClientRect();
        const x = (event.clientX - r.left) / r.width;
        const y = (event.clientY - r.top) / r.height;
        card.style.setProperty('--ry', `${(x - 0.5) * 12}deg`);
        card.style.setProperty('--rx', `${(0.5 - y) * 10}deg`);
        card.style.setProperty('--gx', `${x * 100}%`);
        card.style.setProperty('--gy', `${y * 100}%`);
        card.classList.add('is-tilting');
      });
      card.addEventListener('pointerleave', () => {
        card.classList.remove('is-tilting');
        card.style.removeProperty('--rx');
        card.style.removeProperty('--ry');
      });
    });
  }

  /* ── Stat count-up ── */
  const stats = [...document.querySelectorAll('.hero-stats .stat-num')]
    .map((el) => ({ el, match: el.textContent.trim().match(/^(\d+)(.*)$/) }))
    .filter((s) => s.match);
  if (stats.length && 'IntersectionObserver' in window) {
    const countIO = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      countIO.disconnect();
      const startTime = performance.now();
      const duration = 1400;
      stats.forEach(({ el }) => el.setAttribute('aria-hidden', 'true'));
      (function step(now) {
        const t = clamp01((now - startTime) / duration);
        const eased = 1 - Math.pow(1 - t, 3);
        stats.forEach(({ el, match }) => { el.textContent = `${Math.round(Number(match[1]) * eased)}${match[2]}`; });
        if (t < 1) requestAnimationFrame(step);
        else stats.forEach(({ el, match }) => { el.textContent = match[0]; el.removeAttribute('aria-hidden'); });
      })(startTime);
    }, { threshold: 0.6 });
    countIO.observe(stats[0].el.closest('.hero-stats'));
  }

  request();
})();
