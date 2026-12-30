"use client";
import { useEffect, useRef } from "react";
import palette from "./palette.json";

const {
  "--cream": cream,
  "--teal": teal,
  "--pink": pink,
  "--orange": orange,
  "--blue": blue,
} = palette;
const ink = "#06050a";
const covers = [
  { kind: "grain", colors: [orange, pink, orange, ink], background: ink },
  { kind: "aurora", colors: [blue, pink, blue, cream], background: ink },
  { kind: "mesh", colors: [teal, cream, teal, cream], background: cream },
  { kind: "waves", colors: [blue, teal, blue, ink], background: ink },
];
const wallet = {
  kind: "waves",
  colors: [pink, orange, cream, teal, blue, ink],
  background: blue,
};

export function LiveGradient({ cover }: { cover?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const card = canvas.closest<HTMLElement>(".show");
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    let dispose: (() => void) | undefined;
    let generation = 0;
    function update() {
      const active =
        !reduced.matches && (!card || card.matches(":hover,:focus-visible"));
      if (!active) {
        generation++;
        dispose?.();
        dispose = undefined;
        return;
      }
      if (dispose) return;
      const token = ++generation;
      void import("./gradient-engine")
        .then(({ kindDefaults, mountGradient }) => {
          if (generation !== token) return;
          const theme =
            cover === undefined ? wallet : (covers[cover] ?? covers[0]);
          const gradient = mountGradient(
            canvas,
            {
              ...kindDefaults(theme.kind),
              ...theme,
              scale: cover === undefined ? 1.42 : 1.1,
              warp: 0.72,
              blur: 0.84,
              grain: 0.19,
              seed: 17 + (cover ?? 0),
              speed: 0.75,
              loopSeconds: 22,
              interaction: { pointer: 0, scroll: 0.08 },
            },
            { maxDpr: card ? 1 : 1.35 },
          );
          dispose = () => gradient.unmount();
        })
        .catch(() => {
          /* The original artwork remains visible if the chunk fails. */
        });
    }
    const events = ["pointerenter", "pointerleave", "focus", "blur"];
    for (const event of events) card?.addEventListener(event, update);
    reduced.addEventListener("change", update);
    update();
    return () => {
      generation++;
      dispose?.();
      reduced.removeEventListener("change", update);
      for (const event of events) card?.removeEventListener(event, update);
    };
  }, [cover]);
  return <canvas ref={ref} className="live-gradient" aria-hidden="true" />;
}
