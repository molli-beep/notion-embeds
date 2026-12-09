# Next meeting block: connect your calendar with Zapier

The Next meeting block shows what's in your Meetings database. This Zap keeps that database filled for you: every time a meeting lands on your Google Calendar, Zapier adds it to Notion, and the block picks it up from there.

I already built the Zap, so you don't have to start from a blank screen. You'll copy my template, connect your own accounts, and point it at your database.

**Template link:** https://zapier.com/templates/details/add-new-google-calendar-events-to-a-notion-meetings-database-21fbc3

It's two steps, so it runs on Zapier's free plan.

## Before you start

- Set up the block first with the Notion AI prompt, so your Meetings database already exists.
- Have a real meeting coming up on your calendar. Zapier uses it as the test sample, and it's much easier to check the result with real details in it.

## Step 1: copy the template

1. Open the template link and click the button to use the template.
2. Sign in to Zapier, or make a free account.

You'll land in the Zap editor with both steps already in place.

## Step 2: connect Google Calendar

1. Click the **Google Calendar: New Event** step.
2. Under **Account**, connect the Google account your client meetings are booked on.
3. Under **Calendar**, pick the calendar those meetings land on.
4. Click **Test trigger** and pick an upcoming meeting as the sample.

Want only some meetings in the block (client calls, and not your dentist appointment)? Change the trigger to **New Event Matching Search** and add a word your client meetings always have in the title, like the name of your booking type. That's how you filter on the free plan, since filter steps need a paid plan.

## Step 3: connect Notion

1. Click the **Notion: Create Data Source Item** step.
2. Under **Account**, connect your Notion workspace. When Notion asks which pages Zapier can see, include the page your Meetings database lives on.
3. Under **Data Source**, pick your Meetings database.

If your database doesn't show up in the list, open the database page in Notion, click **•••** at the top right, then **Connections**, and add **Zapier**. Then go back and refresh the list.

## Step 4: check the field mapping

The template maps these for you. Once you pick your database, check that each one is still filled in:

| Notion property | Comes from Google Calendar |
| --- | --- |
| Meeting | Summary (the event title) |
| Include time with date fields | True |
| When: start | Start: Date Time |
| When: end | End: Date Time |
| Join link | Hangout Link (the Google Meet link) |
| Attendees | Attendee Emails |
| Agenda | Description |

If a field came up empty, click the **+** next to it and pick the matching item from the list.

Using Zoom instead of Google Meet? Map **Join link** to **Location**, since that's where most Zoom scheduling tools put the link.

## Step 5: test and turn it on

1. Click **Test step**. Zapier adds your sample meeting to the Meetings database.
2. Open the database in Notion and check the new row: title, date and time, join link.
3. Back in Zapier, click **Publish**.

From now on, new meetings show up in Notion on their own. On the free plan, Zapier checks for new events every 15 minutes, so give it a few minutes.

## Good to know

- **Time zones:** Zapier sends each time with its time zone attached, and the block shows it in the viewer's own time zone. A client in another state sees their local time.
- **Reschedules and cancellations:** this version only adds new meetings. If one moves, update the date in Notion. If it's cancelled, delete the row. (On a paid Zapier plan, you can switch to an "updated event" trigger and add a Find step so changes update the same row.)
- **Per-client views:** if you set the block to show each person only the meetings they're invited to, it matches the viewer's Notion email against the Attendees field. Invite your client with the same email they use for Notion.
- **Past meetings** drop off the block once they end. The rows stay in your database as a record.
