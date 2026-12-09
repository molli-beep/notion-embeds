# Next meeting block: connect your calendar with Zapier

The Next meeting block shows what's in your Meetings database. This Zap keeps that database filled for you: every time a meeting lands on your Google Calendar, Zapier adds it to Notion, and the block picks it up from there.

I already built the Zap, so you don't have to start from a blank screen. You'll copy my template, connect your own accounts, and point it at your database.

**Template link:** https://zapier.com/templates/details/add-new-google-calendar-events-to-a-notion-meetings-database-21fbc3

It's two steps, so it runs on Zapier's free plan.

## Before you start

- Set up the block first with the Notion AI prompt, so your Meetings database already exists.
- Have a real meeting coming up on your calendar. Zapier uses it as the test sample, and it's much easier to check the result with real details in it.

## Step 1: open the template

Open the template link and click **Try it**. Sign in to Zapier, or make a free account. Zapier opens a short guided setup with four parts: Getting started, Connect your apps, Fields and Review.

## Step 2: connect your apps

Click **Select** next to each app:

- **Google Calendar:** the Google account your client meetings are booked on.
- **Notion:** your Notion workspace. When Notion asks which pages Zapier can see, include the page your Meetings database lives on.

## Step 3: pick your database

Under **Fields**, open **Create Data Source Item in Notion** and pick your Meetings database under **Data Source**. Everything else is already mapped for you:

| Notion property | Comes from Google Calendar |
| --- | --- |
| Meeting | Summary (the event title) |
| When | Start and End date and time |
| Join link | Hangout Link (the Google Meet link) |
| Attendees | Attendee Emails |
| Agenda | Description |

If your database doesn't show up in the list, open the database page in Notion, click **•••** at the top right, then **Connections**, and add **Zapier**. Then come back and refresh the list.

Also check **New Event in Google Calendar** and make sure the calendar is the one your client meetings land on.

## Step 4: publish

Click **Next**, then **Publish Zap** on the Review screen.

From now on, new meetings show up in Notion on their own. On the free plan, Zapier checks for new events every 15 minutes, so give it a few minutes after you book something. To check it's working, add a test event to your calendar and watch for the row in Notion.

Using Zoom instead of Google Meet? After publishing, open the Zap, click the Notion step and map **Join link** to **Location**, since that's where most Zoom scheduling tools put the link.

Want only some meetings in the block (client calls, and not your dentist appointment)? Open the Zap, change the trigger to **New Event Matching Search** and add a word your client meetings always have in the title, like the name of your booking type. That's how you filter on the free plan, since filter steps need a paid plan.

## Good to know

- **Time zones:** Zapier sends each time with its time zone attached, and the block shows it in the viewer's own time zone. A client in another state sees their local time.
- **Reschedules and cancellations:** this version only adds new meetings. If one moves, update the date in Notion. If it's cancelled, delete the row. (On a paid Zapier plan, you can switch to an "updated event" trigger and add a Find step so changes update the same row.)
- **Per-client views:** if you set the block to show each person only the meetings they're invited to, it matches the viewer's Notion email against the Attendees field. Invite your client with the same email they use for Notion.
- **Past meetings** drop off the block once they end. The rows stay in your database as a record.
