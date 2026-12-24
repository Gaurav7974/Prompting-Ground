# Security policy

Security fixes target the latest version on `main`.

## Report a vulnerability

Use **Security → Report a vulnerability** on GitHub when available. [GitHub's private reporting guide](https://docs.github.com/en/code-security/how-tos/report-and-fix-vulnerabilities/report-privately) describes the process. If the button is missing, open a public issue asking for a private reporting channel without disclosing the vulnerability.

In private, include the affected commit, expected behavior, impact and minimal reproduction using fictional data. Omit keys, session tokens, personal details and real user prompts. Revoke a leaked credential at its provider immediately.

## Running a live instance

- Keep `GROQ_API_KEY` in a server-side secret store or an ignored `.env.local` file. Never prefix it with `NEXT_PUBLIC_`. Restart after rotation. Old generated-task tickets become invalid.
- The live endpoint has no account check. Anyone who can reach it can spend your provider quota. Set provider limits and enforce access controls or shared rate limits at your hosting boundary before opening a public demo.
- Only enable `TRUST_PROXY_IP` behind a trusted proxy that replaces `X-Real-IP` and prevents direct access to the origin.
- Store the SQLite directory outside any public files. The app serves catalog entries to visitors. Keep private content out of them.
- Prompt improvement sends the submitted draft to Groq. Keep provider credentials out of prompts, and avoid request-body logging in the hosting stack.
