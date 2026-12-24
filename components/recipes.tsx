import { useState } from "react";
import recipes from "@/data/recipes.json";
import { anchorById, tasks } from "@/lib/words";
import { recipeText, taskText } from "@/lib/compose";
import { useCoach } from "./coach";
import { Copy } from "./panel";

function Improve() {
  const [draft, setDraft] = useState("");
  const { ask, status, result, busy, reset } = useCoach();
  return (
    <form className="improve" onSubmit={event => {
      event.preventDefault();
      if (draft.trim() && !busy) ask({ action: "improve", prompt: draft.trim() });
    }}>
      <label htmlFor="draft">your prompt · {draft.length}/600</label>
      <textarea id="draft" rows={3} maxLength={600} value={draft} placeholder="Write a welcome email for my book club."
        onChange={event => { reset(); setDraft(event.target.value); }} />
      <small>Sent to Groq only on submit. Leave out private details.</small>
      <button type="submit" className="primary" disabled={!draft.trim() || busy}>improve →</button>
      <div role="status">{status || (result && <>
        <small>revised prompt · AI</small><p>{result.text}</p>
        <small>why it helps</small><p>{result.detail}</p>
      </>)}</div>
      {result && <Copy label="copy revision" text={result.text} />}
    </form>
  );
}

export function Recipes({ taskId, task: current }: { taskId: string; task: string }) {
  return (
    <section className="chapter recipes" id="recipes" tabIndex={-1} aria-labelledby="recipes-title">
      <header>
        <h2 id="recipes-title"><span className="folio" aria-hidden="true">03</span>Recipes</h2>
        <p>Pick a recipe for your task or bring your own prompt.</p>
        <a href="#lexicon">lexicon ↓</a>
      </header>
      <details className="extra"><summary>Improve my prompt · AI</summary><Improve /></details>
      <RecipeList key={current} taskId={taskId} current={current} />
    </section>
  );
}

function RecipeList({ taskId, current }: { taskId: string; current: string }) {
  const [index, setIndex] = useState(() => tasks.findIndex(task => task.id === taskId));
  const [selected, setSelected] = useState(0);
  const task = tasks[index];
  const recipe = recipes[selected];
  const prompt = recipeText(task.id, recipe.ingredients, recipe.brief, task.id === taskId ? current : undefined);
  return (
    <div className="recipe-layout">
      <div className="index" role="group" aria-label="choose a recipe" onKeyDown={event => {
        const last = recipes.length - 1;
        const current = Array.from(event.currentTarget.children).indexOf(event.target as Element);
        const next = event.key === "ArrowDown" ? (current + 1) % recipes.length
          : event.key === "ArrowUp" ? (current + last) % recipes.length
          : event.key === "Home" ? 0 : event.key === "End" ? last : -1;
        if (next < 0) return;
        event.preventDefault();
        setSelected(next);
        (event.currentTarget.children[next] as HTMLButtonElement).focus();
      }}>
        {recipes.map((item, i) => (
          <button key={item.id} tabIndex={i === selected ? 0 : -1} aria-pressed={i === selected} onClick={() => setSelected(i)}>
            <small>{String(i + 1).padStart(2, "0")}</small>{item.name}
          </button>
        ))}
      </div>
      <label className="compact-index">recipe
        <select value={selected} onChange={event => setSelected(Number(event.target.value))}>
          {recipes.map((item, i) => <option key={item.id} value={i}>{item.name}</option>)}
        </select>
      </label>
      <div className="preview" key={recipe.id}>
        <small className="recipe-no">Recipe {String(selected + 1).padStart(2, "0")} / {recipes.length}</small>
        <h3>{recipe.name}</h3>
        <p>{recipe.blurb}</p>
        <div className="ingredients">{recipe.ingredients.map(id => <span key={id}>{anchorById.get(id)!.word}</span>)}</div>
        <div className="recipe-task">
          <small>{task.id === taskId ? "current task" : "sample task"}</small>
          <button onClick={() => setIndex(i => (i + 1) % tasks.length)}>next task →</button>
        </div>
        <p>{task.id === taskId ? current : taskText(task.id)}</p>
        <details className="prompt-text"><summary>full prompt</summary>
          {prompt.split("\n\n").map((part, i) => {
            const [head, ...rest] = part.split("\n");
            const labelled = head.startsWith("# ");
            return <div key={i}><small>{labelled ? head.slice(2).toLowerCase() : "purpose"}</small><p>{labelled ? rest.join("\n") : part}</p></div>;
          })}
        </details>
        <Copy label="copy recipe" context={recipe.name} text={prompt} />
        {task.id !== taskId && <button onClick={() => setIndex(tasks.findIndex(t => t.id === taskId))}>use current task</button>}
      </div>
    </div>
  );
}
