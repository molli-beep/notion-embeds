# Google Calendar widget for Notion

The Shortcut Shop calendar widget, rebuilt off Replit as one Cloudflare Worker. Same features as the Replit version, in the "Notion-native" design picked on Nov 20, 2026 (mockup: "Calendar Widget — VM Portal mockup").

It lives under the shop at `shop.virtuallymolli.com/tools/notion-google-calendar/`. Static files are in `public/tools/notion-google-calendar/` and use relative links, and the Worker only answers under that path (`BASE` in `src/worker.js`). Once virtuallymolli.com is on Cloudflare, add the Worker route `shop.virtuallymolli.com/tools/notion-google-calendar*`. It is more specific than the shop's own route, so it wins. Until then it runs at the same path on its workers.dev address.

- `…/tools/notion-google-calendar/` is the **builder**: access code, calendars, look, embed link, live preview.
- `…/tools/notion-google-calendar/w?…` is the **widget** buyers paste into a Notion `/embed` block. Everything it needs lives in its URL.

## What it does

- **Calendars:** Google sign-in (read-only) for private calendars, and any public or secret iCal / `.ics` / `webcal://` link (Google, Apple, Outlook). Mix as many as you like, each with its own colour.
- **Views:** Up next, Week, 2 Weeks, Month, with Today and arrows. Clicking a day in Month opens that week. Clicking an event opens it in Google Calendar; video calls get a **Join** button.
- **Look:** accent (Mauve, Mist, Sage, Charcoal), background (Solid, Frosted, Transparent), Notion theme (Light, Dark, Match device), serif or sans titles, 12h/24h, time zone.
- Refreshes every 5 minutes and when the tab comes back into view. Recurring events, moved occurrences, all-day and multi-day events are handled.

## How it's different from the Replit version

- **Google sign-in survives inside Notion.** Replit kept Google tokens in a server-memory session cookie, which Notion's iframe often blocks and which disappeared on every restart. Here the Google refresh token is encrypted (AES-GCM) into the embed link itself, so there is no database and nothing to lose.
- **Embed links don't expire.** Replit's access token lasted 30 days. The new one is signed and has no expiry. Changing `APP_SECRET` invalidates every link if you ever need to.
- **Removed:** the free-form hex colour picker and the "Rounded" font (the design uses the four Shortcut Shop accents and two type styles).

## Who can use it

- **Builder:** buyers signed in to the Shortcut Shop who own `notion-calendar-widget` get straight in. The Worker asks the shop through the `SHOP` service binding (`GET /internal/entitlement`). The access code is a fallback until the shop's sign-in runs on Cloudflare.
- **Embed links** carry a signed pass with the buyer's shop customer ID (never an email). If the shop says they no longer own it (refund), their links stop working within an hour. If the shop can't be reached, links keep working.
- **Calendar links and Google calendar IDs** are encrypted inside the embed URL (`e.` prefix), and calendars Google names after an email show as "Main calendar". Nothing readable in an embed link points at someone's calendar or email.

## Setup

```bash
npm install
npm test          # ICS parsing, link handling, token signing
npx wrangler dev  # needs a .dev.vars file, see below
```

Secrets (`npx wrangler secret put NAME`, or `.dev.vars` locally):

| Name | What |
| --- | --- |
| `ACCESS_CODE` | Fallback only: the code buyers get in their library (same as Replit). Delete it once shop sign-in is live, and existing links keep working. |
| `INTERNAL_SECRET` | Same value as on `shortcut-shop-cf`. Lets this Worker ask the shop who is signed in and whether they own the widget. |
| `APP_SECRET` | Long random string. Signs access tokens and encrypts Google grants. |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | The OAuth client from Google Cloud Console. Without them the builder hides Google sign-in and iCal links still work. |
| `DEV_ALLOW_HTTP_ICS` | Local testing only: set to `1` to allow `http://` feeds. |

In Google Cloud Console, add `https://shop.virtuallymolli.com/tools/notion-google-calendar/auth/google/callback` (and the workers.dev one while testing) to the OAuth client's **Authorized redirect URIs**. The app asks only for `calendar.readonly`, `openid` and `email`.

## Moving buyers over

Existing embeds keep pointing at the Replit app until it's switched off. Once this is live, update the library link and the "Start here" copy, and give existing buyers a note to open the new builder and paste a fresh link.
