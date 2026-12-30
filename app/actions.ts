"use server";
import { z } from "zod";
import { randomBytes, randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { identity } from "./data";
import { auth, destination } from "./auth/client";
import { transaction, query, occupancy, demo, hostedDemo } from "./db";
import { checkout, reconcile } from "./payu";
import type { Show } from "./models";
const text = z.string().trim().min(1).max(120);
const schema = z.object({
  name: text,
  club: text,
  date: z.iso.date(),
  starts: z.iso.time(),
  venue: text,
  price: z.number().int().min(0).max(1000000),
  capacity: z.number().int().positive().max(100000),
  description: z.string().trim().min(1).max(4000),
  artwork: z.number().int().min(0).max(3),
  published: z.boolean(),
  questions: z.array(
    z.object({
      label: text,
      kind: z.enum(["Text", "Choice", "Paragraph"]),
      options: z.string().max(500),
      required: z.boolean(),
      newStep: z.boolean().optional(),
    }),
  ),
});
class Notice extends Error {}
function check(
  condition: unknown,
  message = "Access denied.",
): asserts condition {
  if (!condition) throw new Notice(message);
}
export async function act(
  action: string,
  input: Record<string, any>,
): Promise<{
  order?: string;
  error?: string;
  payment?: ReturnType<typeof checkout>;
  message?: string;
  to?: string;
}> {
  try {
    const jar = await cookies();
    if (action === "logout") {
      if (!demo) await (await auth(true)).auth.signOut({ scope: "local" });
      jar.delete("ec-session");
      return { to: "/" };
    }
    if (action === "login") {
      let token = "";
      if (demo) token = z.enum(["admin", "manager", "guest"]).parse(input.role);
      else {
        const email = z.email().parse(input.email).toLowerCase();
        const client = await auth(true);
        if (input.password !== undefined) {
          const password = z.string().min(1).max(1024).parse(input.password);
          const { data, error } = await client.auth.signInWithPassword({
            email,
            password,
          });
          check(
            !error && !!data.user?.email_confirmed_at,
            "Sign-in failed. Check your email and password or request a sign-in link.",
          );
          jar.delete("ec-next");
          const next = destination(input.next);
          return {
            to:
              next === "/" &&
              data.user?.email?.toLowerCase() ===
                process.env.ADMIN_EMAIL?.toLowerCase()
                ? "/admin"
                : next,
          };
        }
        const { error } = await client.auth.signInWithOtp({
          email,
          options: {
            emailRedirectTo: new URL("/auth/callback", process.env.SITE_URL)
              .href,
          },
        });
        check(
          !error,
          "Could not send a sign-in link. Check the address or try again later.",
        );
        jar.set("ec-next", destination(input.next), {
          path: "/",
          httpOnly: true,
          sameSite: "lax",
          secure: true,
          maxAge: 3600,
        });
        return { message: "Check your email for a sign-in link." };
      }
      jar.set("ec-session", token, {
        httpOnly: true,
        secure: !demo || hostedDemo,
        sameSite: "lax",
        path: "/",
      });
      return {};
    }
    check(!hostedDemo, "This public demo is read-only.");
    const user = await identity();
    check(user.email, "Sign in again to continue.");
    const can = (club: string) => user.admin || user.clubs.includes(club);
    if (action === "club") {
      check(user.admin);
      await query("insert into clubs(name,description) values($1,$2)", [
        text.parse(input.name),
        z.string().max(500).parse(input.description),
      ]);
      return {};
    }
    if (action === "manager") {
      check(user.admin);
      await query(
        input.remove
          ? "delete from managers where email=$1 and club=$2"
          : "insert into managers(email,club) values($1,$2) on conflict do nothing",
        [z.email().parse(input.email).toLowerCase(), text.parse(input.club)],
      );
      return {};
    }
    if (action === "save") {
      const e = schema.parse(input);
      check(can(e.club));
      check(
        new Set(e.questions.map((q) => q.label)).size === e.questions.length,
        "Use unique questions.",
      );
      check(
        e.questions.every(
          (q) =>
            q.kind !== "Choice" ||
            q.options.split(",").filter((s) => s.trim()).length >= 2,
        ),
        "Add at least two choices separated by commas.",
      );
      const id = input.id ? text.parse(input.id) : randomUUID();
      await transaction(async (q) => {
        const [old] = await q("select * from events where id=$1 for update", [
          id,
        ]);
        if (input.id) {
          check(old && old.club === e.club);
          const [usage] = await q(
            `select (${occupancy}) used from events e where id=$1`,
            [id],
          );
          check(
            e.capacity >= Number(usage.used),
            "Capacity is below the number of booked and reserved seats.",
          );
        }
        await q(
          `insert into events(id,name,club,date,starts,venue,price,capacity,description,artwork,published,questions) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
 on conflict(id) do update set name=$2,date=$4,starts=$5,venue=$6,price=$7,capacity=$8,description=$9,artwork=$10,published=$11,questions=$12`,
          [
            id,
            e.name,
            e.club,
            e.date,
            e.starts,
            e.venue,
            e.price,
            e.capacity,
            e.description,
            e.artwork,
            e.published,
            JSON.stringify(e.questions),
          ],
        );
      });
      return { to: "/manage" };
    }
    const id = text.parse(input.id);
    if (action === "scan") {
      const [entry] = await query(
        "select t.*,e.club,e.name,o.attendee from tickets t join events e on e.id=t.event_id left join orders o on o.id=t.order_id where t.id=$1",
        [id],
      );
      check(
        entry && can(entry.club) && entry.event_id === input.event,
        "This ticket does not match this event.",
      );
      const [updated] = await query(
        "update tickets set status='Checked in' where id=$1 and status='Valid' returning id",
        [id],
      );
      check(updated, "Ticket already checked in or invalid.");
      return { message: "Checked in · " + (entry.attendee || id) };
    }
    if (action === "verify") {
      const [o] = await query(
        "select o.*,e.club from orders o join events e on e.id=o.event_id where o.id=$1",
        [id],
      );
      check(o && (o.email === user.email || can(o.club)));
      await reconcile(id);
      return { message: "Payment status refreshed." };
    }
    check(action === "book");
    const name = text.regex(/^[^|\r\n]+$/).parse(input.name);
    const phone = z
      .string()
      .regex(/^[6-9]\d{9}$/)
      .parse(input.phone);
    check(!user.email.includes("|"));
    return await transaction(async (q) => {
      const [e] = await q<Show>(
        "select * from events where id=$1 and published and (date+starts::time)>timezone('Asia/Kolkata',now()) for update",
        [id],
      );
      check(e, "Registration has closed.");
      check(input.price === e.price, "The price changed. Refresh this page.");
      const answers: Record<string, string> = Object.create(null);
      for (const field of e.questions) {
        const v = z
          .string()
          .trim()
          .max(2000)
          .parse(
            Object.hasOwn(input.answers, field.label)
              ? input.answers[field.label]
              : "",
          );
        check(!field.required || v, "Please answer " + field.label);
        if (v && field.kind === "Choice")
          check(
            field.options
              .split(",")
              .map((s) => s.trim())
              .includes(v),
            "Invalid choice.",
          );
        answers[field.label] = v;
      }
      const [previous] = await q(
        "select * from orders where email=$1 and event_id=$2 and (state in ('Confirmed','Review') or (state='Pending' and created>now()-interval '15 minutes'))",
        [user.email, id],
      );
      if (previous) return { to: "/tickets" };
      const [space] = await q(
        `select capacity-(${occupancy}) as seats from events e where id=$1`,
        [id],
      );
      check(Number(space.seats) > 0, "This event is fully booked.");
      const order = randomBytes(10).toString("hex");
      const payment =
        e.price && !demo
          ? checkout(order, e.price, name, user.email, phone)
          : undefined;
      await q(
        "insert into orders(id,event_id,email,attendee,phone,amount,answers,state) values($1,$2,$3,$4,$5,$6,$7,$8)",
        [
          order,
          id,
          user.email,
          name,
          phone,
          e.price,
          JSON.stringify(answers),
          payment ? "Pending" : "Confirmed",
        ],
      );
      if (!payment)
        await q(
          "insert into tickets(id,event_id,amount,order_id) values($1,$2,$3,$4)",
          [randomUUID(), id, e.price, order],
        );
      return payment ? { payment, order } : { to: "/tickets", order };
    });
  } catch (e) {
    if (e instanceof Notice) return { error: e.message };
    if (e instanceof z.ZodError)
      return {
        error:
          "Check " +
          (e.issues[0].path.join(".") || "your details") +
          ". " +
          e.issues[0].message,
      };
    return {
      error:
        "Unable to complete this request. Check your details or try again later.",
    };
  }
}
