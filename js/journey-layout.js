// Where the 3D logo should be, given the scroll position.
//
// The page marks out "spots" for the logo (the hero, a space beside the
// services and pricing headings, Lee's photo, a space in the contact section).
// A spot near the middle of the screen pulls the logo to it; between spots the
// logo docks into the progress rail at the side (or fades away on phones,
// where there's no rail). No dependencies, so the maths can be tested in Node.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.JourneyLayout = factory();
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // A spot holds the logo while its centre is within HOLD of the viewport
  // centre (as a fraction of the viewport height) and lets go by RELEASE.
  const HOLD = 0.2;
  const RELEASE = 0.55;

  const clamp01 = (v) => Math.min(1, Math.max(0, v));
  const smoothstep = (a, b, v) => {
    const t = clamp01((v - a) / (b - a));
    return t * t * (3 - 2 * t);
  };

  // How strongly a spot holds the logo: 1 at the centre, 0 once it has moved away.
  function spotWeight(rect, viewportHeight) {
    if (!rect || rect.height <= 0) return 0;
    const centre = rect.top + rect.height / 2;
    const distance = Math.abs(centre - viewportHeight / 2) / viewportHeight;
    return 1 - smoothstep(HOLD, RELEASE, distance);
  }

  // spots: [{ pose, rect: { top, left, width, height } }] in viewport pixels.
  // rail:  { x, top, bottom } in viewport pixels, or null when hidden.
  function compute({ viewportHeight, scrollY, maxScroll, spots, rail }) {
    let primary = null;
    spots.forEach((spot) => {
      const weight = spotWeight(spot.rect, viewportHeight);
      if (weight > 0 && (!primary || weight > primary.weight)) primary = { pose: spot.pose, rect: spot.rect, weight };
    });
    const progress = maxScroll > 0 ? clamp01(scrollY / maxScroll) : 0;
    return {
      primary,
      progress,
      rail: rail ? { x: rail.x, y: rail.top + progress * (rail.bottom - rail.top) } : null,
    };
  }

  return { compute, spotWeight, HOLD, RELEASE };
}));
