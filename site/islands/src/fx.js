// Motion (motion.dev) and Anime.js (animejs.com), bundled into one classic script for the static pages.
// site.js calls window.Fx when it is there and falls back to no animation when it is not.
// Every helper does nothing (or jumps to the end) when the reader asked for reduced motion.
import { animate as motionAnimate, inView } from "motion";
import { animate } from "animejs/animation";
import { createDrawable } from "animejs/svg";
import { set, stagger } from "animejs/utils";

const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

window.Fx = {
  /** Motion: run fn once, the first time node is at least `amount` in view. */
  onView(node, fn, amount = 0.25) {
    if (reduced()) {
      fn();
      return;
    }
    let done = false;
    const stop = inView(node, () => {
      if (done) return;
      done = true;
      fn();
      queueMicrotask(() => stop());
    }, { amount });
  },

  /** Motion: count a number from 0 to `to`, writing it with `text(value)`; the last frame writes `text(to)`. */
  count(node, to, text, duration = 1.1) {
    if (reduced()) {
      node.textContent = text(to);
      return;
    }
    motionAnimate(0, to, {
      duration,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (v) => { node.textContent = text(v); },
      onComplete: () => { node.textContent = text(to); },
    });
  },

  /** Anime.js: draw SVG paths from their start to their end, one after another. */
  draw(paths, { duration = 900, gap = 0 } = {}) {
    const list = [...paths].filter(Boolean);
    if (reduced() || !list.length) return;
    animate(createDrawable(list), { draw: ["0 0", "0 1"], duration, delay: stagger(gap), ease: "outCubic" });
  },

  /** Anime.js: bars start empty and fill one after another once their container is in view. */
  growOnView(container, bars) {
    const list = [...bars];
    if (reduced() || !list.length) return;
    set(list, { scaleX: 0 });
    window.Fx.onView(container, () => {
      animate(list, { scaleX: [0, 1], duration: 850, delay: stagger(70), ease: "outExpo" });
    });
  },

  /** Anime.js: draw small line charts once their container is in view. */
  drawOnView(container, paths, options) {
    const list = [...paths];
    if (reduced() || !list.length) return;
    set(createDrawable(list), { draw: "0 0" });
    window.Fx.onView(container, () => window.Fx.draw(list, options));
  },
};
