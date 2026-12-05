const EASE = "cubic-bezier(.2,.8,.2,1)";
const KINDS = {
  brand: { from: "translateX(-14px)", duration: 550, first: 0, step: 0 },
  fade: { from: "none", duration: 500, first: 80, step: 35 },
  head: { from: "translateY(16px)", duration: 700, first: 120, step: 110 },
  card: { from: "translateY(20px)", duration: 650 },
  block: { from: "translateY(14px)", duration: 550 },
  slide: { from: "translateX(-16px)", duration: 600 },
};

export const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export const come = (e, from, delay, duration, easing = EASE) =>
  e.animate([{ opacity: 0, transform: from }, { opacity: 1, transform: "none" }], { duration, delay, easing, fill: "backwards" });

export const riseIn = (e) => { if (!still()) come(e, "translateY(24px) scale(.97)", 0, 450); };

function countUp(e, delay) {
  const text = e.textContent, start = performance.now() + delay;
  const tick = (now) => {
    const t = Math.min(1, Math.max(0, (now - start) / 1200));
    e.textContent = t < 1 ? String(Math.round(Number(text) * (1 - (1 - t) ** 4))) : text;
    if (t < 1) requestAnimationFrame(tick);
  };
  e.textContent = "0";
  requestAnimationFrame(tick);
}

export function wake() {
  document.documentElement.classList.add("moving");
  const items = [...document.querySelectorAll("[data-rise]")];
  const play = (e, delay) => {
    const { from, duration } = KINDS[e.dataset.rise];
    e.classList.add("risen");
    if (still()) return;
    come(e, from, delay, duration);
    e.querySelectorAll("td").forEach((cell) => { if (/^\d+$/.test(cell.textContent)) countUp(cell, delay + 150); });
  };
  const count = {};
  const delay = (kind) => {
    const { first = 380, step = 80 } = KINDS[kind], key = "first" in KINDS[kind] ? kind : "rest";
    count[key] = (count[key] ?? -1) + 1;
    return first + Math.min(count[key], 12) * step;
  };
  const later = items.filter((e) => {
    const r = e.getBoundingClientRect();
    if (r.bottom <= 0) e.classList.add("risen");
    else if (r.top < innerHeight) play(e, delay(e.dataset.rise));
    else return true;
    return false;
  });
  const seen = new IntersectionObserver((entries) => {
    let k = 0;
    for (const x of entries) if (x.isIntersecting) { seen.unobserve(x.target); play(x.target, Math.min(k++, 4) * 70); }
  }, { rootMargin: "0px 0px -6% 0px", threshold: 0.06 });
  later.forEach((e) => seen.observe(e));
  addEventListener("beforeprint", () => { items.forEach((e) => e.classList.add("risen")); document.getAnimations().forEach((a) => a.finish()); });
}
