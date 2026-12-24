import { useEffect } from "react";

export function useSection() {
  useEffect(() => {
    const sections = Array.from(document.querySelectorAll<HTMLElement>("main > .chapter[id]"));
    let frame = 0;
    function sync() {
      frame = 0;
      const atEnd = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
      const line = Math.min(120, window.innerHeight * 0.2);
      const active = sections.findLast(section => atEnd || section.getBoundingClientRect().top <= line);
      const hash = active ? "#" + active.id : "";
      if (hash !== location.hash) {
        // Native anchor clicks create entries. Passive reading only updates the current one.
        history.replaceState(null, "", location.pathname + location.search + hash);
      }
    }
    function schedule() {
      if (!frame) frame = requestAnimationFrame(sync);
    }
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    window.addEventListener("hashchange", schedule);
    if (location.hash === "#reels") schedule();
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("hashchange", schedule);
    };
  }, []);
}
