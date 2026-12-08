# Task review (Notion custom block)

A nicer approval view for the **Task Drafts** database in Virtually Molli OS. It shows each
proposed task as a card, lets you fix Goes To, client, project, owner, effort and due date in
place, and has Approve, Needs fix and Skip buttons with an Undo.

Approve sets **Status** to `Approved`, the same value the database's Approved button sets, so the
automation that moves approved drafts into Moxie or My Task Tracker keeps working. For Moxie
tasks, Approve stays off until the client and Moxie project names are filled in.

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
