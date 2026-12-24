import { useLayoutEffect, useRef } from "react";

const spinDuration = 3800;
const x1 = 0.28;
const x2 = 0.22;

// For cubic-bezier(x1, 0, x2, 1), find when each word reaches the arrow.
function crossingTimes(steps: number) {
  return Array.from({ length: steps }, (_, i) => {
    const progress = (i + 1) / steps;
    const t = 0.5 + Math.sin(Math.asin(2 * progress - 1) / 3);
    const time = 3 * (1 - t) ** 2 * t * x1 + 3 * (1 - t) * t ** 2 * x2 + t ** 3;
    return time * spinDuration;
  });
}

function position(offset: number) {
  const distance = Math.abs(offset);
  return {
    transform: "rotate(" + offset * 9 + "deg)",
    opacity: distance >= 3 ? 0 : 1 / (1 + 1.9 * distance ** 2),
    filter: "blur(" + Math.min(distance, 3) * 1.25 + "px)",
  };
}

export function Reel({ words, moving, land, sync }: {
  words: string[];
  moving: boolean;
  land: () => void;
  sync: (animation: Animation, offsets: number[]) => void;
}) {
  const track = useRef<HTMLSpanElement>(null);
  const end = words.length - 3;
  useLayoutEffect(() => {
    if (!moving) return;
    const rows = Array.from(track.current!.children);
    if (!rows[0]?.animate) return land();
    const animations = rows.map((row, i) => {
      const frames: Keyframe[] = [];
      // Sample focus between words. One easing curve drives the entire rotation.
      for (let j = 2; j <= end; j += 0.25) {
        frames.push(position(i - j));
      }
      return row.animate(frames, {
        duration: spinDuration,
        easing: `cubic-bezier(${x1}, 0, ${x2}, 1)`,
        fill: "both",
      });
    });
    animations[end].onfinish = land;
    sync(animations[end], crossingTimes(end - 2));
    const timer = setTimeout(land, spinDuration + 300);
    return () => {
      clearTimeout(timer);
      for (const animation of animations) {
        animation.onfinish = null;
        animation.cancel();
      }
    };
  }, [moving, words, end, land, sync]);

  return (
    <span className="wheel" aria-hidden="true">
      <svg width="76" height="60" viewBox="0 0 76 60" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
        <path pathLength="1" strokeWidth="4.4" d="M4 41C17 51 35 34 30 18C26 5 10 13 17 25C25 39 48 21 69 30" />
        <path pathLength="1" strokeWidth="5" d="M55 13Q61 23 70 30Q60 33 50 42" />
      </svg>
      <span ref={track}>
        {words.map((word, i) => (
          <span className="wheel-row" data-selected={i === end} key={i} style={position(i - end)}>
            <span style={{ fontSize: Math.min(1, 12 / word.length) + "em" }}>{word}</span>
          </span>
        ))}
      </span>
    </span>
  );
}
