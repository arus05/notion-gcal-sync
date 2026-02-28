import { google } from "googleapis";
import { createHmac, timingSafeEqual } from "crypto";

export default async (request: Request) => {
  console.log("Received request")
  // --- Verify the request is from Notion ---
  const body = await request.text();
  const signature = request.headers.get("X-Notion-Signature");

  if (!signature || !process.env.NOTION_VERIFICATION_TOKEN) {
    console.warn("Unauthorized request")
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
    });
  }

  const calculatedSignature = `sha256=${createHmac("sha256", process.env.NOTION_VERIFICATION_TOKEN).update(body).digest("hex")}`;

  const isTrusted = timingSafeEqual(
    Buffer.from(calculatedSignature),
    Buffer.from(signature)
  );

  if (!isTrusted) {
    console.warn("Invalid signature")
    return new Response(JSON.stringify({ error: "Invalid signature" }), {
      status: 401,
    });
  }

  // --- Parse the verified payload ---
  const payload = JSON.parse(body);
  console.log(payload)

  const properties = payload.data || payload;
  const title = properties["Name"] || properties["Title"] || "Untitled Event";
  const date = properties["Date"];
  const description = properties["Description"] || "";

  if (!date) {
    return new Response(JSON.stringify({ error: "No date found" }), {
      status: 400,
    });
  }

  const startDate = typeof date === "object" ? date.start : date;
  const endDate = typeof date === "object" && date.end ? date.end : startDate;

  // --- Create Google Calendar event ---
  const auth = new google.auth.JWT({
    email: process.env.GOOGLE_CLIENT_EMAIL,
    key: process.env.GOOGLE_PRIVATE_KEY?.replace(/\\n/g, "\n"),
    scopes: ["https://www.googleapis.com/auth/calendar.events"],
  });

  const calendar = google.calendar({ version: "v3", auth });

  const isAllDay = startDate.length === 10;

  const event = isAllDay
    ? {
        summary: title,
        description,
        start: { date: startDate },
        end: { date: endDate },
      }
    : {
        summary: title,
        description,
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