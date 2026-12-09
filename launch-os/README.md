# Launch OS blocks

Four Notion custom blocks in one Worker (`launch-os`). Every block reads and writes **My Task Tracker**, so launch work, goal milestones and marketing to-dos all land in one task list. Subtasks use the tracker's own Parent task / Sub-task relation and show under any task in any block.

| Block | Slash command | Goes on | Data sources to bind |
|---|---|---|---|
| Launch plan | `/launch-plan` | A launch's own page in Projects | My Task Tracker, Projects |
| Launches | `/launches` | Projects page, Launches tab | My Task Tracker, Projects |
| Year goals | `/year-goals` | Goals page | My Task Tracker, Goals |
| Marketing calendar | `/marketing-calendar` | Marketing OS | My Task Tracker, Social, Email, Blog |

## Deploy (from the Mac)

```sh
cd launch-os
npm install
npm run typecheck && npm run build && npm run build:blocks
ntn workers deploy --name launch-os
```

Then type the slash command on each page, and bind the data sources in the block's settings. Field names are matched by the names in `src/index.ts`.

## Look-only preview

`npm run preview` and open `http://localhost:5173/?block=launch` (or `launches`, `goals`, `marketing`). It uses the sample rows in `preview/mock/store.ts`, not Notion.
