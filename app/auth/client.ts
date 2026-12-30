import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
export async function auth(writable = false) {
  const jar = await cookies();
  return createServerClient(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_ANON_KEY!,
    {
      cookieOptions: {
        httpOnly: true,
        secure: true,
        sameSite: "lax",
        path: "/",
      },
      cookies: {
        getAll: () => jar.getAll(),
        setAll(items) {
          if (writable)
            for (const { name, value, options } of items)
              jar.set(name, value, options);
        },
      },
    },
  );
}
export function destination(value: unknown) {
  return typeof value === "string" &&
    /^\/(admin|manage|tickets|events\/[\w-]+)$/.test(value)
    ? value
    : "/";
}
