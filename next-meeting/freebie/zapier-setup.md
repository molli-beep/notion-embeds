# Next meeting block: the Zapier setup

This Zap is the other half of the freebie. Every time a meeting lands on your Google Calendar, Zapier adds it to your Meetings database in Notion, and the Next meeting block picks it up from there. It's two steps, so it runs on Zapier's free plan.

Set up the block first (with the Notion AI prompt), so your Meetings database already exists.

## Step 1: the trigger (Google Calendar)

- **App:** Google Calendar
- **Trigger:** New Event Matching Search, if you only want some meetings (client calls, say) in the portal. Use New Event if you want everything.
- **Calendar:** the one your client meetings land on.
- **Search term** (New Event Matching Search only): a word your client meetings always have in the title or description, like the name of your booking type ("Client Meeting"). This is how you filter on the free plan, since filter steps need a paid plan.

Test the trigger and pick a real upcoming meeting as the sample, so the next step has something to map.

## Step 2: the action (Notion)

- **App:** Notion
- **Action:** Create Data Source Item (older Zaps call it Create Database Item)
- **Data source:** your Meetings database

Map the fields like this:

| Notion property | From Google Calendar |
| --- | --- |
| Meeting | Summary (the event title) |
| When | Event Begins for the start. If Zapier shows an end date box, put Event Ends there. |
| Join link | Hangout Link for Google Meet. For Zoom, use Location (or Conference Data URI, if your Zoom app adds it). |
| Attendees | Attendee Emails |
| Agenda | Description |

Test the step, check the new row in Notion, then turn the Zap on.

## Good to know

- **Time zones:** Zapier sends times with the time zone attached, and the block shows them in whatever time zone the viewer is in. A client in another time zone sees their own local time.
- **Reschedules and cancellations:** this two-step version adds new meetings only. If a meeting moves, update the row in Notion (or delete it if it's cancelled). On a paid Zapier plan you can switch the trigger to New or Updated Event and add a Find step so changes update the same row.
- **Client portals:** if you picked "each person sees only the meetings they're invited to," the block matches the viewer's Notion email against the Attendees list. Your client needs to be invited to the meeting with the same email they use for Notion.
- **Past meetings** drop off the block on their own once they end. The rows stay in your database as a record.
