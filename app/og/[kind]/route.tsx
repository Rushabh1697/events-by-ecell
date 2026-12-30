import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { pages, publicEvent } from "../../social";
import { fmt } from "../../models";
import palette from "../../palette.json";
import sharp from "sharp";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ kind: string }> },
) {
  const { kind } = await params;
  const key = kind.replace(/\.jpg$/, "");
  const event = key.startsWith("event-")
    ? await publicEvent(key.slice(6))
    : undefined;
  const page =
    key === "home" || key === "events" || key === "clubs" ? pages[key] : null;
  if (!kind.endsWith(".jpg") || (!page && !event))
    return new Response(null, { status: 404 });
  const [art, font] = await Promise.all([
    readFile(process.cwd() + "/app/og/pass.png"),
    readFile(
      process.cwd() +
        "/node_modules/geist/dist/fonts/geist-sans/Geist-Bold.ttf",
    ),
  ]);
  const cream = palette["--cream"];
  const image = new ImageResponse(
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        width: 1200,
        height: 630,
        backgroundColor: "black",
        color: "white",
        padding: "62px 68px",
        fontFamily: "Geist",
      }}
    >
      <img
        alt=""
        width={1020}
        height={535}
        src={"data:image/png;base64," + art.toString("base64")}
        style={{ position: "absolute", right: 0, top: 48 }}
      />
      <div
        style={{
          display: "flex",
          alignItems: "center",
          fontSize: 32,
          letterSpacing: -1.4,
        }}
      >
        {[palette["--teal"], palette["--pink"], palette["--orange"]].map(
          (color) => (
            <div
              key={color}
              style={{
                background: color,
                width: 10,
                height: 33,
                transform: "skewX(-19deg)",
                marginRight: 4,
              }}
            />
          ),
        )}
        <span style={{ marginLeft: 15 }}>Events by E-Cell</span>
      </div>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          height: 391,
          width: 550,
          letterSpacing: "-0.06em",
          fontSize: 84,
          lineHeight: 1.04,
        }}
      >
        {event ? (
          <div
            style={{
              fontSize: event.name.length > 28 ? 52 : 72,
              lineClamp: 3,
              wordBreak: "break-word",
              letterSpacing: "-0.045em",
            }}
          >
            {event.name}
          </div>
        ) : (
          page &&
          page.slice(0, 2).map((line, i) => (
            <div key={line} style={{ color: i ? cream : "white" }}>
              {line}
            </div>
          ))
        )}
      </div>
      {event ? (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            fontSize: 28,
            letterSpacing: -0.8,
            color: cream,
          }}
        >
          <div>{`${fmt(event.date)} · ${event.starts} IST`}</div>
          <div style={{ color: "white", width: 650, lineClamp: 1 }}>
            {event.venue}
          </div>
        </div>
      ) : (
        <div
          style={{
            display: "flex",
            color: cream,
            fontSize: 25,
            letterSpacing: -0.6,
          }}
        >
          {key === "clubs"
            ? "Explore campus communities"
            : key === "events"
              ? "Find your next ticket"
              : "Discover events and clubs"}
        </div>
      )}
    </div>,
    {
      width: 1200,
      height: 630,
      fonts: [{ name: "Geist", data: font, weight: 700 }],
    },
  );
  const jpeg = await sharp(await image.arrayBuffer())
    .jpeg({ quality: 91, chromaSubsampling: "4:4:4" })
    .toBuffer();
  return new Response(new Uint8Array(jpeg), {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "public, max-age=300, s-maxage=600",
    },
  });
}
