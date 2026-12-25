"use client";

import { useState } from "react";
import sources from "@/data/sources.json";
import type { RadarSnapshot } from "@/lib/radar";
import { Copy } from "./panel";

export function Radar({ task }: { task: string }) {
  const [data, setData] = useState<RadarSnapshot>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [slot, setSlot] = useState<number>();

  async function load(nextRefresh = false, rotate = false) {
    if (loading) return;
    setLoading(true);
    setError("");
    const targetSlot = rotate && slot !== undefined ? slot + 1 : slot;
    const params = new URLSearchParams();
    if (targetSlot !== undefined) params.set("slot", String(targetSlot));
    if (nextRefresh && !rotate) params.set("refresh", "1");
    try {
      const res = await fetch("/api/radar" + (params.toString() ? "?" + params.toString() : ""), {
        cache: "no-store",
        signal: AbortSignal.timeout(18000),
      });
      if (!res.ok) throw new Error();
      const json = (await res.json()) as RadarSnapshot;
      setData(json);
      setSlot(json.slot);
    } catch {
      setError("Could not reach live sources right now.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="chapter radar" id="radar" tabIndex={-1} aria-labelledby="radar-title">
      <header>
        <h2 id="radar-title"><span className="folio" aria-hidden="true">05</span>Live Radar</h2>
        <p>Fresh terms pulled in real time from {sources.length} labs, tools, and AI engineer feeds.</p>
        <a href="#reels">back to spin ↑</a>
      </header>
      <div className="radar-bar">
        <button type="button" className="primary" disabled={loading} onClick={() => load(!!data, false)}>
          {loading ? "Scanning live sources..." : data ? "Refresh batch" : "Scan live sources"}
        </button>
        {data && (
          <button type="button" disabled={loading} onClick={() => load(false, true)}>
            Next 3 sources →
          </button>
        )}
        <small role="status">
          {error || (data ? `${data.checkedSources.filter(s => s.ok).length}/${data.checkedSources.length} reachable · ${data.live ? "live AI draft" : "headlines only"}` : "On-demand · unreviewed drafts stay separate from the curated spinner.")}
        </small>
      </div>
      {data && (
        <>
          <div className="radar-sources" aria-label="sources checked">
            {data.checkedSources.map(source => (
              <a key={source.name} href={source.url} target="_blank" rel="noreferrer" data-ok={source.ok}>
                {source.name} ↗{source.headline && <span> · {source.headline}</span>}
              </a>
            ))}
          </div>
          {data.signals.length > 0 ? (
            <div className="radar-grid">
              {data.signals.map(signal => (
                <article key={signal.id} className="radar-card">
                  <small>{signal.role} · {signal.track} · live draft</small>
                  <h3>{signal.word}</h3>
                  <p>{signal.meaning}</p>
                  <p className="radar-why">{signal.why}</p>
                  <div className="radar-actions">
                    <Copy label="copy prompt" context={signal.word} text={`${task} ${signal.clause}`} />
                    <a href={signal.url} target="_blank" rel="noreferrer">{signal.source} ↗</a>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <p className="radar-empty">
              {data.live
                ? "No brand-new orthogonal terms found in this slice — try the next 3 sources."
                : "Live extraction is cooling down or offline. Browse the reachable source links above or try again shortly."}
            </p>
          )}
        </>
      )}
    </section>
  );
}
