import { cookies } from "next/headers";
import { auth, destination } from "../client";
import { NextResponse } from "next/server";
export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const flowId = url.searchParams.get("sb_flow_id");
  const jar = await cookies();
  let to = "/login?expired=1";
  if (code && process.env.DATABASE_URL) {
    const { data, error } = await (
      await auth(true)
    ).auth.exchangeCodeForSession(code, flowId ? { flowId } : undefined);
    if (!error && data.session) to = destination(jar.get("ec-next")?.value);
  }
  jar.delete("ec-next");
  const result = NextResponse.redirect(
    new URL(to, process.env.SITE_URL || url.origin),
    303,
  );
  result.headers.set("Cache-Control", "private, no-store");
  result.headers.set("Referrer-Policy", "no-referrer");
  return result;
}
