"use server";
import { scrypt, randomUUID } from "node:crypto";
import { promisify } from "node:util";
const derive = promisify(scrypt);
import { query, hostedDemo, transaction } from "../db";
import { validate, type Team } from "./rules";

async function credentials(name: string, code: string) {
  if (
    hostedDemo ||
    typeof name !== "string" ||
    name.length > 120 ||
    typeof code !== "string" ||
    !/^\d{4}$/.test(code)
  )
    return;
  return [name, ((await derive(code, name, 32)) as Buffer).toString("hex")];
}
export async function openTeam(
  name: string,
  code: string,
): Promise<Team | null> {
  const args = await credentials(name, code);
  if (!args) return null;
  // Serialize attempts for a team across all Vercel instances.
  return transaction(async (q) => {
    const [attempt] = await q(
      "select code_hash=$2 as matched, failed_codes from singularity_teams where name=$1 and (retry_after is null or retry_after<=now()) for update",
      args,
    );
    if (!attempt) return null;
    if (!attempt.matched) {
      await q(
        `update singularity_teams set
        retry_after=case when failed_codes>=4 then now()+interval '15 minutes' end,
        failed_codes=(failed_codes+1)%5 where name=$1`,
        [name],
      );
      return null;
    }
    if (attempt.failed_codes)
      await q(
        "update singularity_teams set failed_codes=0,retry_after=null where name=$1",
        [name],
      );
    const [team] = await q<Team>(
      "select original,response,revision,(select state from singularity_payments where team=name and state!='Failed' order by (state='Confirmed') desc limit 1) as status from singularity_teams where name=$1",
      [name],
    );
    return team ?? null;
  });
}
export async function saveTeam(
  name: string,
  code: string,
  revision: number,
  input: unknown,
) {
  const team = await openTeam(name, code);
  if (!team) return "Check your team and code.";
  const entry = validate(input, team.original.length);
  if (!entry)
    return "Check the phone, track and roster. Each participant must have a distinct name.";
  if (team.revision === revision) {
    const rows = await query(
      "update singularity_teams set response=$3::jsonb,revision=revision+1,updated_at=now() where name=$1 and code_hash=$2 and revision=$4 returning revision",
      [...(await credentials(name, code))!, JSON.stringify(entry), revision],
    );
    if (rows.length) return "";
  }
  return "The roster was updated elsewhere. Reopen your team to load the latest version.";
}

import { checkout } from "../payu";
import { reconcileTeam } from "./payment";
import { demo } from "../db";
export async function payTeam(name: string, code: string, revision: number) {
  const args = await credentials(name, code);
  if (
    !args ||
    demo ||
    !process.env.PAYU_KEY ||
    !process.env.PAYU_SALT ||
    process.env.PAYU_MODE !== "live"
  )
    return null;
  if (!(await openTeam(name, code))) return null;
  return transaction(async (q) => {
    const [row] = await q(
      "select response, revision from singularity_teams where name=$1 and code_hash=$2 for update",
      args,
    );
    if (!row?.response || row.revision !== revision) return null;
    const [existing] = await q(
      "select id from singularity_payments where team=$1 and state!='Failed'",
      [name],
    );
    if (existing) return null;
    const id = "SH-" + randomUUID().replaceAll("-", "").slice(0, 21);
    const { members, email, phone } = row.response;
    const payment = checkout(id, 1000, members[0], email, phone.slice(-10));
    await q(
      "insert into singularity_payments(id,team,amount) values ($1,$2,1000)",
      [id, name],
    );
    return payment;
  });
}
export async function refreshTeam(name: string, code: string) {
  const args = await credentials(name, code);
  if (!args) return null;
  const team = await openTeam(name, code);
  if (team?.status !== "Pending") return team;
  const [pending] = await query(
    "select id from singularity_payments join singularity_teams on team=name where name=$1 and code_hash=$2 and state='Pending'",
    args,
  );
  if (pending) await reconcileTeam(pending.id);
  return openTeam(name, code);
}
