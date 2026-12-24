import { useRef, useState } from "react";
import type { Edition } from "@/lib/daily";
import guesses from "@/data/guesses.json";
import { anchorById } from "@/lib/words";

export function GuessWord({ onCorrect, yesterday, save }: { yesterday?: Edition; save: (entry: Edition) => void; onCorrect: (id: string) => void }) {
  const [remaining, setRemaining] = useState(guesses);
  const [pick, setPick] = useState("");
  const example = useRef<HTMLParagraphElement>(null);
  const [started, setStarted] = useState(false);
  const review = !started && yesterday;
  const options = review ? [review.other, review.third] : [];
  if (review) options.splice(Number(review.date.slice(-2)) % 3, 0, review.word);
  const round = review ? { answer: review.word, options, text: review.quiz, clue: review.quiz, why: review.why } : remaining[0];
  const label = (id: string) => review ? id : anchorById.get(id)!.word;
  const [start, end] = round.text.split(round.clue);
  const correct = pick === round.answer;
  const word = label(round.answer);

  function next() {
    const deck = remaining.length > 1 ? remaining.slice(1) : [...guesses];
    const choices = deck.filter(item => item !== round);
    const first = choices[Math.floor(Math.random() * choices.length)];
    if (!review) setRemaining([first, ...deck.filter(item => item !== first)]);
    setStarted(true);
    setPick("");
    example.current?.focus({ preventScroll: true });
    if (example.current && example.current.getBoundingClientRect().top < 0) {
      example.current.scrollIntoView({ block: "start" });
    }
  }

  return (
    <section className="chapter guess" id="guess" tabIndex={-1} aria-labelledby="guess-title">
      <header>
        <h2 id="guess-title"><span className="folio" aria-hidden="true">02</span>Guess the word</h2>
        <a href="#recipes">recipes ↓</a>
      </header>
      <div className="guess-layout">
        <div className="excerpt">
          <small>{review ? "yesterday’s word" : "reply no. " + String(guesses.length - remaining.length + 1).padStart(2, "0")}</small>
          <p ref={example} tabIndex={-1} aria-live="polite" aria-atomic="true">
            <span key={round.answer}>{start}<span className={pick && !review ? "clue" : undefined}>{round.clue}</span>{end}</span>
          </p>
        </div>
        <div className="choices" role="group" aria-labelledby="guess-question">
          <p id="guess-question">{review ? "Which technique would help?" : "Which word shaped this reply?"}</p>
          {round.options.map((id, i) => {
            const hit = !!pick && id === round.answer;
            const miss = pick === id && !correct;
            return (
              <button key={id} aria-disabled={!!pick} tabIndex={pick ? -1 : 0}
                className={hit ? "hit" : miss ? "miss" : ""}
                onClick={() => {
                  if (pick) return;
                  setPick(id);
                  if (id === round.answer) {
                    if (review) save(review);
                    else onCorrect(id);
                  }
                }}>
                <span className="letter" aria-hidden="true">
                  {"ABC"[i]}
                </span>
                {label(id)}
                {(hit || miss) && <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2">
                  <path pathLength="1" d={hit ? "M3 13l6 6L21 5" : "M5 5l14 14M19 5 5 19"} />
                </svg>}
              </button>
            );
          })}
        </div>
      </div>
      <div className="verdict">
        <div role="status" aria-atomic="true">
          {pick && <p><em>{correct ? "You got it." : "It was " + word + "."}</em> {correct && <span className="sr-only">{word}. </span>}{round.why}</p>}
        </div>
        {pick && <button className="primary" onClick={next}>next one →</button>}
      </div>
    </section>
  );
}
