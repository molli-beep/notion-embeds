# Task review (Notion custom block)

A simple approval list for the **Task Drafts** database in Virtually Molli OS. It shows each
proposed task on one line with where it came from, where it goes and when it's due, plus
**Approve** and **Skip** buttons (with Undo). Click a task to open the draft in a side peek. It has
no frame or background, so it fills the block like a native Notion list.

Approve sets **Status** to `Approved` and Skip sets it to `Skipped`, the same values the database's
buttons set, so the automation that moves approved drafts keeps working.

## Deploy (on the Mac)

Needs Node 22 or later.

```sh
npm install -g ntn          # Notion's command-line tool
ntn login                   # pick the Virtually Molli workspace
cd task-review-block
npm install
ntn workers availability --json   # customBlocksAvailability should say "enabled"
ntn workers deploy --name task-review
ntn workers customblocks make --key taskReview --target "<Notion page URL>"
```

Then on the page, open the block's settings, choose **Data access**, pick **Task Drafts**, and map
each field to the column with the same name. Approve the block's permission prompt the first time
it loads. Later changes only need `ntn workers deploy`.

You can also type `/task-review` on any page to add another copy.

## Look-only preview

`npx vite --config preview/vite.config.ts` serves the block with sample rows and fake saves, so
the design can be checked without Notion. Add `?theme=dark` for dark mode.
