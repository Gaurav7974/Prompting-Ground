const paths = {
  settings: "M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0m6 10a2 2 0 1 1-4 0 2 2 0 0 1 4 0",
  history: "M4 10a8 8 0 1 1 1 6M4 4v6h6m2-2v5l3 2",
  audio: "M3 9h4l5-4v14l-5-4H3z M16 8a6 6 0 0 1 0 8 M19 5a10 10 0 0 1 0 14",
  muted: "M3 9h4l5-4v14l-5-4H3z M16 10l5 5m0-5-5 5",
  shuffle: "M3 6h2c6 0 8 12 14 12h2m-3-3 3 3-3 3 M3 18h2c2 0 3-1 5-4m4-5c2-3 3-3 5-3h2m-3-3 3 3-3 3",
  fold: "M5 3l7 6 7-6 M5 21l7-6 7 6",
  unfold: "M5 9l7-6 7 6 M5 15l7 6 7-6",
  undo: "M9 4 3 10l6 6 M3 10h11a6 6 0 0 1 6 6v3",
  close: "M5 5l14 14M5 19 19 5",
  book: "M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14",
  lock: "M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3 M12 14v3",
  unlock: "M4 11h14v10H4z M14 11V6a4 4 0 0 1 8 0v1 M11 15v2",
  dice: "M3 3h18v18H3z M7 7h.8m8.4 0h.8M11.6 12h.8M7 17h.8m8.4 0h.8",
};

export function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg className="icon" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"
      fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d={paths[name]} />
    </svg>
  );
}
