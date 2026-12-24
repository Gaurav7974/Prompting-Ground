"use client";

export default function Error({ retry }: { error: unknown; retry: () => void }) {
  return (
    <main className="stage">
      <p>the reels stopped.</p>
      <button className="primary" onClick={() => retry()}>reset</button>
    </main>
  );
}
