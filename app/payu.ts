import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { transaction, occupancy, query, demo } from "./db";
const hash = (...parts: string[]) =>
  createHash("sha512").update(parts.join("|")).digest("hex");
const live = process.env.PAYU_MODE === "live";
const key = process.env.PAYU_KEY!,
  salt = process.env.PAYU_SALT!;
export function checkout(
  txnid: string,
  total: number,
  firstname: string,
  email: string,
  phone: string,
) {
  if (!key || !salt || !process.env.SITE_URL?.startsWith("https://") || demo)
    throw Error("PayU unavailable");
  const surl = new URL("/api/payu", process.env.SITE_URL).href;
  const amount = total.toFixed(2),
    productinfo = "Event Ticket";
  return {
    url: live
      ? "https://secure.payu.in/_payment"
      : "https://test.payu.in/_payment",
    fields: {
      key,
      txnid,
      amount,
      firstname,
      email,
      phone,
      productinfo,
      surl,
      furl: surl,
      hash: hash(
        key,
        txnid,
        amount,
        productinfo,
        firstname,
        email,
        ...Array(10).fill(""),
        salt,
      ),
    },
  };
}
export function validCallback(p: Record<string, string>) {
  if (demo || !key || !salt || p.key !== key || !p.txnid || !p.hash)
    return false;
  const extra = p.additionalCharges || p.additional_charges;
  const expected = hash(
    ...(extra ? [extra] : []),
    salt,
    p.status,
    ...Array(5).fill(""),
    p.udf5,
    p.udf4,
    p.udf3,
    p.udf2,
    p.udf1,
    p.email,
    p.firstname,
    p.productinfo,
    p.amount,
    p.txnid,
    key,
  );
  const actual = Buffer.from(p.hash);
  return (
    actual.length === expected.length &&
    timingSafeEqual(actual, Buffer.from(expected))
  );
}
export async function reconcile(id: string) {
  if (demo || !key || !salt) throw Error("PayU unavailable");
  const [order] = await query("select * from orders where id=$1", [id]);
  if (!order || order.state === "Confirmed" || order.state === "Review") return;
  await applyVerification(id, await verifyPayment(id));
}
export async function verifyPayment(id: string): Promise<Detail | undefined> {
  if (demo || !key || !salt) throw Error("PayU unavailable");
  const command = "verify_payment";
  const response = await fetch(
    "https://" +
      (live ? "info" : "test") +
      ".payu.in/merchant/postservice?form=2",
    {
      method: "POST",
      body: new URLSearchParams({
        key,
        command,
        var1: id,
        hash: hash(key, command, id, salt),
      }),
      signal: AbortSignal.timeout(10000),
      cache: "no-store",
    },
  );
  if (!response.ok) throw Error("Verification unavailable");
  const detail = (await response.json()).transaction_details?.[id];
  return detail;
}
type Detail = {
  txnid: string;
  status: string;
  unmappedstatus?: string;
  mihpayid?: string;
  transaction_amount?: string;
  amt?: string;
};
export async function applyVerification(
  id: string,
  detail: Detail | undefined,
) {
  if (!detail || detail.txnid !== id) return;
  if (detail.status === "failure") {
    await query(
      "update orders set state='Failed' where id=$1 and state='Pending'",
      [id],
    );
    return;
  }
  if (
    detail.status !== "success" ||
    detail.unmappedstatus !== "captured" ||
    !detail.mihpayid
  )
    return;
  await transaction(async (q) => {
    const [order] = await q("select event_id from orders where id=$1", [id]);
    if (!order) return;
    const [event] = await q("select * from events where id=$1 for update", [
      order.event_id,
    ]);
    const [row] = await q("select * from orders where id=$1 for update", [id]);
    if (["Confirmed", "Review"].includes(row.state)) return;
    const [space] = await q(
      `select capacity-(${occupancy}) as left_count from events e where id=$1`,
      [event.id],
    );
    const [duplicate] = await q(
      "select 1 from orders where email=$1 and event_id=$2 and state='Confirmed'",
      [row.email, event.id],
    );
    const [hold] = await q(
      "select 1 from orders where id=$1 and state='Pending' and created>now()-interval '15 minutes'",
      [id],
    );
    const review =
      Number(detail.transaction_amount ?? detail.amt) !== row.amount ||
      duplicate ||
      (!hold && Number(space.left_count) <= 0);
    await q("update orders set state=$2,payment_id=$3 where id=$1", [
      id,
      review ? "Review" : "Confirmed",
      String(detail.mihpayid),
    ]);
    if (!review)
      await q(
        "insert into tickets(id,event_id,order_id,amount) values ($1,$2,$3,$4)",
        [randomUUID(), event.id, id, row.amount],
      );
  });
}
