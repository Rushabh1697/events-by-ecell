import { readFileSync, writeFileSync } from "node:fs";
import { randomInt, scryptSync } from "node:crypto";
const rows = readFileSync("private/rosters.txt", "utf8")
  .trim()
  .split("\n")
  .map((line) => line.split("|"));
const csv = ["Team,Registered size,Private code"];
const quote = (s) => "'" + s.replaceAll("'", "''") + "'";
if (rows.length !== 65 || new Set(rows.map((r) => r[0])).size !== 65)
  throw Error("Check roster");
const issued = new Set();
const values = rows.map(([team, ...names]) => {
  if (
    names.length < 2 ||
    names.length > 4 ||
    new Set(names).size !== names.length
  )
    throw Error(team);
  let code;
  do {
    code = String(randomInt(1000, 10000));
  } while (issued.has(code));
  issued.add(code);
  csv.push('"' + team.replaceAll('"', '""') + '",' + names.length + "," + code);
  return (
    "(" +
    [team, JSON.stringify(names), scryptSync(code, team, 32).toString("hex")]
      .map(quote)
      .join(",") +
    ")"
  );
});
const write = (file, text) =>
  writeFileSync("private/" + file, text, { mode: 0o600, flag: "wx" });
write("team-codes.csv", csv.join("\r\n"));
write(
  "teams.sql",
  readFileSync("singularity.sql", "utf8") +
    "\ninsert into public.singularity_teams(name,original,code_hash) values\n" +
    values.join(",\n") +
    ";",
);
