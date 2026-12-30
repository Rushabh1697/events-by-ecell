import { identity } from "../../data";
import { hostedDemo, query } from "../../db";
import type { Team } from "../rules";
export async function GET() {
  if (hostedDemo || !(await identity()).admin)
    return new Response(null, { status: 403 });
  const teams = await query<Team & { name: string; updated_at: string }>(
    "select name,original,response,(select state from singularity_payments where team=name and state!='Failed' limit 1) as status,updated_at::text from singularity_teams order by lower(name)",
  );
  const rows = [
    [
      "Team",
      "Registered size",
      "Original roster",
      "Confirmed size",
      "Leader",
      "Phone",
      "Member 2",
      "Member 3",
      "Member 4",
      "Track",
      "Leader email",
      "Payment",
      "Updated",
    ],
    ...teams.map(({ name, original, response: r, status, updated_at }) => [
      name,
      original.length,
      original.join(" | "),
      r?.members.length,
      r?.members[0],
      r?.phone,
      r?.members[1],
      r?.members[2],
      r?.members[3],
      r?.track,
      r?.email,
      status ?? "Unpaid",
      updated_at,
    ]),
  ];
  return new Response(
    rows
      .map((row) =>
        row
          .map(
            (value) =>
              '"' +
              String(value ?? "")
                .replace(/^\s*[=+@-]/, "'$&")
                .replaceAll('"', '""') +
              '"',
          )
          .join(","),
      )
      .join("\r\n"),
    {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": "attachment; filename=singularity-hack.csv",
        "Cache-Control": "private, no-store",
      },
    },
  );
}
