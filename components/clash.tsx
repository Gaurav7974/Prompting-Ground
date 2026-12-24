import { memo, useState } from "react";
import clashes from "@/data/clashes.json";
import type { Catalog } from "@/lib/words";
import { findClash } from "@/lib/clash";
import type { Spin } from "@/lib/types";
import { Copy } from "./panel";

function WordPicker({ catalog, label, value, other, onChange }: {
  catalog: Catalog;
  label: string;
  value: string;
  other: string;
  onChange: (id: string) => void;
}) {
  const { byId: anchorById, groups: byRole } = catalog;
  const partner = anchorById.get(other)!;
  const matches = new Set(partner.conflicts);
  const groups = [
    { label: "clashes with " + partner.word, items: partner.conflicts.map(id => anchorById.get(id)!) },
    ...[...byRole].map(([label, anchors]) => ({ label, items: anchors.filter(a => !matches.has(a.id)) })),
  ];
  return (
    <section>
      <label>
        {label}
        <select value={value} onChange={event => onChange(event.target.value)}>
          {groups.filter(group => group.items.length > 0).map(group => (
            <optgroup key={group.label} label={group.label}>
              {group.items.slice().sort((a, b) => a.word.localeCompare(b.word)).map(anchor => (
                <option key={anchor.id} value={anchor.id}>{anchor.word}</option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>
      <p>{anchorById.get(value)!.clause}</p>
    </section>
  );
}

export const Clash = memo(function Clash({ catalog, deal }: { catalog: Catalog; deal: Spin }) {
  const [ids, setIds] = useState(["exhaustive", "minimal"]);
  const [a, b] = ids;
  const clash = findClash(clashes, a, b);
  const joined = ids.map(id => catalog.byId.get(id)!.clause).join(" ");

  return (
    <section className="clash" aria-label="Clash">
        <p>Two words can pull an answer in opposite directions. A compromise keeps what matters from each.</p>

      <div className="examples">
        <button onClick={() => setIds([deal.reels[0].anchorId, b === deal.reels[0].anchorId ? a : b])}>use {deal.reels[0].surface}</button>
        <button onClick={() => {
          const next = clash ? (clashes.indexOf(clash) + 1) % clashes.length : 0;
          setIds([clashes[next].a, clashes[next].b]);
        }}>another clash →</button>
      </div>
      <div className="pickers">
        <WordPicker catalog={catalog} label="first word" value={a} other={b} onChange={id => setIds([id, b])} />
        <WordPicker catalog={catalog} label="second word" value={b} other={a} onChange={id => setIds([a, id])} />
      </div>
      <div className="result" aria-live="polite">
        {a === b ? <small>pick two different words</small> : clash ? (
          <>
            <div><small>where they clash</small><p>{clash.tension}</p></div>
            <div>
              <small>a compromise</small>
              <p>{clash.reconcile}</p>
              <Copy label="copy compromise" text={clash.reconcile} />
            </div>
          </>
        ) : (
          <>
            <small>no clash on record for this pair</small>
            <div>
              <p>{joined}</p>
              <Copy label="copy both" text={joined} />
            </div>
          </>
        )}
      </div>
    </section>
  );
});
