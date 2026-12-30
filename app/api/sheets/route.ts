import { load, sheetsReady, identity } from "../../data";
import { report, type Filter } from "../../report";
import { JWT } from "google-auth-library";

export async function POST(req: Request) {
  if (!(await identity()).admin) return new Response(null, { status: 403 });
  if (!sheetsReady())
    return Response.json(
      { error: "Configure the admin and Sheets credentials first." },
      { status: 503 },
    );
  if (
    req.headers.get("origin") !== new URL(req.url).origin ||
    req.headers.get("content-type") !== "application/json"
  )
    return new Response(null, { status: 403 });
  const f: Filter = await req.json().catch(() => null);
  if (
    !f ||
    ![7, 30, 90].includes(f.days) ||
    typeof f.club !== "string" ||
    typeof f.event !== "string"
  )
    return new Response(null, { status: 400 });
  try {
    const data = await load();
    if (data.demo)
      return Response.json(
        { error: "Connect live data before exporting." },
        { status: 409 },
      );
    const r = report(data, f);
    if (!r.rows.length)
      return Response.json({ error: "No matching events." }, { status: 409 });
    const matrix = [
      [
        "E-Cell",
        r.start,
        data.today,
        f.club || "All clubs",
        f.event ? r.rows[0].name : "All events",
      ],
      ["Revenue (INR)", "Tickets", "Checked in", "Events"],
      [r.total, r.valid.length, r.checked, r.rows.length],
      [],
      [
        "Event",
        "Club",
        "Date",
        "Capacity",
        "Tickets in period",
        "Checked in",
        "Revenue (INR)",
      ],
      ...r.rows.map((e) => [
        e.name,
        e.club,
        e.date,
        e.capacity,
        e.sold,
        e.checked,
        e.revenue,
      ]),
      [],
      ["Ticket ID", "Event", "Issued", "Status", "Amount (INR)"],
      ...r.tickets.map((t) => [
        t.id,
        r.rows.find((e) => e.id === t.event_id)!.name,
        t.issued,
        t.status,
        t.amount,
      ]),
    ];
    const auth = new JWT({
      email: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
      key: process.env.GOOGLE_PRIVATE_KEY!.replace(/\\n/g, "\n"),
      scopes: ["https://www.googleapis.com/auth/spreadsheets"],
    });
    const id = process.env.GOOGLE_SHEET_ID!;
    const url =
      "https://sheets.googleapis.com/v4/spreadsheets/" + encodeURIComponent(id);
    const title = "E-Cell Report";
    const meta = await auth.request<{
      sheets: {
        properties: {
          title: string;
          sheetId: number;
          gridProperties: { rowCount: number; columnCount: number };
        };
      }[];
    }>({ url: url + "?fields=sheets.properties" });
    const tab = meta.data.sheets
      .map((s) => s.properties)
      .find((p) => p.title === title);
    const sheetId =
      tab?.sheetId ??
      Math.max(...meta.data.sheets.map((s) => s.properties.sheetId)) + 1;
    const gridProperties = {
      rowCount: Math.max(tab?.gridProperties.rowCount || 0, matrix.length),
      columnCount: Math.max(tab?.gridProperties.columnCount || 0, 7),
    };
    const resize = tab
      ? {
          updateSheetProperties: {
            properties: { sheetId, gridProperties },
            fields: "gridProperties.rowCount,gridProperties.columnCount",
          },
        }
      : { addSheet: { properties: { sheetId, title, gridProperties } } };
    const rows = matrix.map((row) => ({
      values: row.map((v) => ({
        userEnteredValue:
          typeof v === "number" ? { numberValue: v } : { stringValue: v },
      })),
    }));
    await auth.request({
      url: url + ":batchUpdate",
      method: "POST",
      data: {
        requests: [
          resize,
          {
            updateCells: {
              range: { sheetId },
              fields: "userEnteredValue",
              rows,
            },
          },
        ],
      },
    });
    return Response.json({
      url:
        "https://docs.google.com/spreadsheets/d/" + id + "/edit#gid=" + sheetId,
    });
  } catch {
    return Response.json(
      {
        error:
          "Export failed. Check database access, Sheets API credentials and spreadsheet editor permissions.",
      },
      { status: 502 },
    );
  }
}
