import { useLayoutEffect, useRef } from "react";
export function useSwitcher<T extends HTMLElement>(tab: string | number) {
  const group = useRef<T>(null);
  useLayoutEffect(() => {
    const bar = group.current!;
    const button = bar.querySelector<HTMLButtonElement>(
      "button[aria-pressed=true]",
    )!;
    function place() {
      bar.style.setProperty("--offset", button.offsetLeft + "px");
      bar.style.setProperty("--size", button.offsetWidth + "px");
    }
    place();
    const scroller = bar.parentElement!;
    const left =
      button.getBoundingClientRect().left -
      scroller.getBoundingClientRect().left +
      scroller.scrollLeft;
    if (
      left < scroller.scrollLeft ||
      left + button.offsetWidth > scroller.scrollLeft + scroller.clientWidth
    ) {
      scroller.scrollTo({
        left: left + (button.offsetWidth - scroller.clientWidth) / 2,
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "instant"
          : "smooth",
      });
    }
    const observer = new ResizeObserver(place);
    observer.observe(bar);
    observer.observe(button);
    return () => observer.disconnect();
  }, [tab]);
  return group;
}
