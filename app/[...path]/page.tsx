import { site } from "../data";
import Portal from "../portal";
import { notFound, redirect } from "next/navigation";
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ path: string[] }>;
  searchParams: Promise<{ next?: string }>;
}) {
  const { path } = await params;
  const [page] = path;
  if (!["events", "clubs", "tickets", "manage", "login"].includes(page))
    notFound();
  const data = await site(page === "manage");
  if (["tickets", "manage"].includes(page) && !data.user.email)
    redirect("/login?next=/" + page);
  const next = (await searchParams).next;
  return (
    <Portal
      data={data}
      path={path}
      next={
        typeof next === "string" &&
        /^\/(admin|manage|tickets|events\/[\w-]+)$/.test(next)
          ? next
          : "/"
      }
    />
  );
}

import { social, publicEvent } from "../social";
export async function generateMetadata({
  params,
}: {
  params: Promise<{ path: string[] }>;
}) {
  const {
    path: [page, id],
  } = await params;
  if (page === "events")
    return social("events", id ? await publicEvent(id) : undefined, id);
  if (page === "clubs") return social("clubs");
  return { robots: { index: false } };
}
