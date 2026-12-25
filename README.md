# Prompting Ground

**What changes when you add one word to a prompt?** Spin the wheel, see what the word means, then compare two AI replies to the same task.

![Prompting Ground spinner with dialogue selected and its meaning below](docs/spinner.png)

## Try it

Start with **dialogue**. With live answers configured, choose **See the difference** to compare these prompts.

| Original | With one word |
| --- | --- |
| Plan a picnic for six. | Plan a picnic for six. dialogue. |

The second request adds exactly the word and a period. No hidden definition goes with it. Sometimes both replies look alike. Spin again to change the word, or choose **New example** to keep the word and change the task.

## Run locally

Use Node.js 24 and npm 11. From the project folder, run

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000) or the URL printed by Next.js. The initial build fetches Google Fonts. No account, API key or separate database server is required for local play.

| Available without a key | Requires a server-side Groq key |
| --- | --- |
| Spin, read definitions, swap words and revisit recent prompts | Compare replies and generate fresh tasks |
| Play 18 guessing rounds and explore 10 recipes | Get new daily words, explanations and topic examples |
| Collect, search and recall words in the Lexicon | Discover additional spinner words and improve a draft |

Press **Space** or **Enter** in the spinner area to spin. Select the landed word for its reusable instruction and alternatives. **Esc** closes a dialog. Sound starts off, and the wheel follows your reduced-motion preference.

Links like `/#today`, `/#guess`, `/#recipes` and `/#lexicon` open a section directly. Scrolling back to the spinner clears the section from the URL.

![Guess the word reveals dialogue and highlights the clue in a short exchange](docs/guess.png)

## Enable live features

Copy [`.env.example`](.env.example) to `.env.local`, set `GROQ_API_KEY` there and restart Next.js. Keep the key on the server. The settings menu lets you switch live features off for local spins.

If live requests are limited, the browser waits for the server’s retry window before sending more. Spins keep their saved definitions. A word from the collection fills in for the daily feature. If a comparison is unavailable, you can copy the full instruction and retry later.

- **Word of the day** rotates through official [OpenAI](https://developers.openai.com/api/docs/guides/prompt-engineering), [Claude](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices), [Gemini](https://aistudio.google.com/docs/prompting-strategies), [Cursor](https://cursor.com/blog/agent-best-practices) and [GitHub Copilot](https://docs.github.com/en/copilot/concepts/prompting-and-context/prompt-engineering) guides.
- **Spinner discovery** checks OpenAI and Claude on the first live visit each UTC day. It can add up to three words. Some days produce none. Source links identify where a word appeared. The explanations and examples are generated and can be wrong.
- **Improve my prompt** sends a draft to Groq when you submit it. Leave out sensitive information.

## How it fits together

The Next.js App Router serves a React playground and two server endpoints, `POST /api/play` and `GET /api/radar`. The base catalog lives in [data](data). A browser stores personal progress and saved daily entries. Node's built-in SQLite stores shared discoveries in `.prompting-ground/words.sqlite`.

## Test and run the production build

```sh
npm run lint
npm test
npm start
```

Lint runs TypeScript and script syntax checks. Tests validate data, simulate deals and swaps, build the app, and exercise the production API with local fixtures. They do not need a real Groq key. To build alone, run `npm run build`.

For persistent discoveries, point `PROMPTING_DATA_DIR` at a writable directory on persistent storage. The live endpoint uses a per-process quota. Read [SECURITY.md](SECURITY.md) before hosting a public demo.

## Contribute

Have a word that changes an answer in a surprising way? See [CONTRIBUTING.md](CONTRIBUTING.md). Released under the [MIT license](LICENSE).
