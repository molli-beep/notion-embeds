# Next meeting (freebie)

A Notion custom block that shows the next meeting from a Meetings database, fed by a two-step Zapier Zap (Google Calendar → Notion). Built as a Virtually Molli freebie.

- `freebie/notion-ai-prompt.md`: what buyers paste into Notion AI. It asks five setup questions (colors, font, database, who's invited filter, booking link), then builds the block from the source below.
- `freebie/zapier-setup.md`: the Zap, step by step.
- `src/index.ts`: the Worker and its `meetings` data source.
- `block/src/App.tsx`: the block. Everything a buyer changes is in `SETTINGS` at the top.
- `preview/`: look-only preview with sample meetings (`npm run preview`, then `?state=soon|later|now|empty`, `&accent=%23hex`, `&font=Name&serif=1`, `&mode=viewer`, `&w=320`).

Deploy it yourself with `ntn workers deploy` (Node 22+).
