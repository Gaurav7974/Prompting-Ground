# Contributing to Prompting Ground

Start with [local setup](README.md#run-locally). You can run all automated checks without a Groq key. Use Node 24 and npm 11. Keep a pull request focused on one change.

## Suggest a word

Try adding the word to two unrelated tasks. Describe the change you expect in each reply. Include one example where the word might make the answer worse.

- Check `data/anchors.json` and `data/aliases.json` for an existing technique first. Keep IDs stable so existing Lexicons still work.
- Add one entry in `data/anchors.json` and 3–8 unique aliases in `data/aliases.json`. Pick a role and set `complexity` to `simple`, `intermediate` or `complex`. The spinner, explanation style, filters and word counts follow this data automatically.
- Explain the idea in everyday words within 90 characters. Use a tiny example if it helps. Write the reusable instruction as a direct request. Cite an original source for technical claims.
- Record conflicts on both words and describe a compromise in `data/clashes.json`. Check recipes and guessing rounds that use the word.
- Run `npm run validate:data` while editing.

## Before opening a pull request

Run `npm run lint` and `npm test`. For interface changes, check the affected flow at phone and desktop widths, with the keyboard and with reduced motion. Include the steps you tried and screenshots where helpful.

Use fictional inputs. Keep keys, environment files, local database files and personal details out of commits, screenshots and logs. Check your [commit email settings](https://docs.github.com/en/account-and-profile/how-tos/email-preferences/setting-your-commit-email-address) before committing.

Report security issues through [the security policy](SECURITY.md). Contributions are provided under the [MIT license](LICENSE).
