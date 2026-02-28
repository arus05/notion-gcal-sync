import { google } from "googleapis";

export default async (request: Request) => {
  // Parse the incoming webhook payload from Notion
  const payload = await request.json();
  console.log(payload)

  // Extract event details from Notion properties
  // Adjust these property names to match YOUR Notion database
  const properties = payload.data || payload;

  const title = properties["Name"] || properties["Title"] || "Untitled Event";
  const date = properties["Date"]; // e.g., "2026-03-15" or {"start": "2026-03-15", "end": "2026-03-16"}
  const description = properties["Description"] || "";

  if (!date) {
    return new Response(JSON.stringify({ error: "No date found" }), {
      status: 400,
    });
  }

  // Parse date - Notion can send dates in various formats
  const startDate = typeof date === "object" ? date.start : date;
  const endDate = typeof date === "object" && date.end ? date.end : startDate;

  // Authenticate with Google using the service account
  const auth = new google.auth.JWT({
    email: process.env.GOOGLE_CLIENT_EMAIL,
    key: process.env.GOOGLE_PRIVATE_KEY?.replace(/\\n/g, "\n"),
    scopes: ["https://www.googleapis.com/auth/calendar.events"],
  });

  const calendar = google.calendar({ version: "v3", auth });

  // Determine if it's an all-day event or a timed event
  const isAllDay = startDate.length === 10; // "2026-03-15" vs "2026-03-15T10:00:00"

  const event = isAllDay
    ? {
        summary: title,
        description: description,
        start: { date: startDate },
        end: { date: endDate },
      }
    : {
        summary: title,
        description: description,
        start: { dateTime: startDate, timeZone: "Asia/Kuala_Lumpur" },
        end: { dateTime: endDate, timeZone: "Asia/Kuala_Lumpur" },
      };

  try {
    const result = await calendar.events.insert({
      calendarId: process.env.GOOGLE_CALENDAR_ID || "primary",
      requestBody: event,
    });

    return new Response(
      JSON.stringify({ success: true, eventId: result.data.id }),
      { status: 200 }
    );
  } catch (error) {
    console.error("Error creating calendar event:", error);
    return new Response(
      JSON.stringify({ error: "Failed to create event" }),
      { status: 500 }
    );
  }
};