import { hostedDemo, query } from "../db";
import { identity } from "../data";
import Form from "./form";
import "./style.css";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Singularity Hack · Team confirmation",
  robots: { index: false },
};
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ demo?: string }>;
}) {
  const practice = (await searchParams).demo === "1";
  if (hostedDemo && !practice)
    return <p>Team confirmation is unavailable in demo mode.</p>;
  const admin = !practice && (await identity()).admin;
  const teams = practice
    ? [{ name: "Demo Team", size: 4 }]
    : await query<{ name: string; size: number }>(
        "select name,jsonb_array_length(original) as size from singularity_teams order by lower(name)",
      );
  return (
    <main className="sh">
      <section>
        <header>
          <small>E-CELL　 /　 {practice ? "DEMO" : "FINALISTS"}</small>
          <h1>Singularity Hack</h1>
          <p>Team confirmation</p>
        </header>
        <Form
          key={String(practice)}
          practice={practice}
          ready={
            !!(
              process.env.DATABASE_URL &&
              process.env.PAYU_KEY &&
              process.env.PAYU_SALT &&
              process.env.PAYU_MODE === "live"
            )
          }
          teams={teams}
        />
        {admin && (
          <a className="export" href="/singularity-hack/responses">
            Download team responses ↓
          </a>
        )}
      </section>
    </main>
  );
}
