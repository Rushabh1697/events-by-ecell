import { reconcileTeam } from "../../singularity-hack/payment";
import { validCallback, reconcile } from "../../payu";
export async function POST(req: Request) {
  const form = await req.formData().catch(() => null);
  if (!form) return new Response("Invalid payload", { status: 400 });
  const data = Object.fromEntries(form) as Record<string, string>;
  if (!validCallback(data))
    return new Response("Invalid callback", { status: 400 });
  const hack = data.txnid.startsWith("SH-");
  const destination = hack ? "/singularity-hack?return=1" : "/tickets";
  try {
    if (hack) await reconcileTeam(data.txnid);
    else await reconcile(data.txnid);
  } catch {
    if (!new URL(req.url).searchParams.has("webhook"))
      return Response.redirect(new URL(destination, process.env.SITE_URL), 303);
    return new Response("Verification pending. Please retry.", {
      status: 503,
    });
  }
  if (new URL(req.url).searchParams.has("webhook")) return new Response("OK");
  return Response.redirect(new URL(destination, process.env.SITE_URL), 303);
}
