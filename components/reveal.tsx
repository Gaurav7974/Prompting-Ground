import { useLayoutEffect, useRef, type ReactNode } from "react";

export function Meaning({ word, text, visible, children }: {
  word: string;
  text?: string;
  visible: boolean;
  children: ReactNode;
}) {
  const content = useRef<HTMLDivElement>(null);

  // Keep the previous space while waiting. Measure the new paragraph during the spin.
  useLayoutEffect(() => {
    const node = content.current;
    if (!node) return;
    const box = node.parentElement!;
    const measure = () => { box.style.height = node.offsetHeight + "px"; };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [text]);

  const words = text?.split(" ") ?? [];
  const delays = words.map(part =>
    62 + Math.min(part.length, 10) * 6 + (/[,;:.!?]["”]?$/.test(part) ? 85 : 0)
  );
  // Preserve the cadence of short lines and cap the wait for the last word.
  const duration = delays.slice(0, -1).reduce((sum, n) => sum + n, 0);
  const pace = duration > 1750 ? 1750 / duration : 1;
  let delay = 0;
  return (
    <div className="definition-line" data-visible={visible}>
      <span className="sr-only" aria-live="polite" aria-atomic="true">
        {visible && text ? word + ". " + text : ""}
      </span>
      {text ? (
        <div ref={content}>
          <p key={text} aria-hidden="true">
            {words.map((part, i) => {
              const start = delay;
              delay += delays[i] * pace;
              return (
                <span key={i} className="meaning-word" style={{ animationDelay: Math.round(start) + "ms" }}>
                  {i > 0 && " "}{part}
                </span>
              );
            })}
          </p>
          {children}
        </div>
      ) : visible && <small className="meaning-wait">…</small>}
    </div>
  );
}
