import "@fontsource-variable/geist";
import "./style.css";
import "./portal.css";
import "./discover.css";
import { AppFrame } from "./frame";
import { hostedDemo } from "./db";
import { identity } from "./data";
import palette from "./palette.json";
import { social } from "./social";
export const metadata = social("home");
export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body style={palette as React.CSSProperties}>
        {hostedDemo && (
          <div
            style={{
              background: "#ddeec3",
              color: "#111",
              textAlign: "center",
              padding: 7,
              fontSize: 13,
            }}
          >
            Read-only demo · Sample data · Payments disabled
          </div>
        )}
        <AppFrame user={await identity()}>{children}</AppFrame>
      </body>
    </html>
  );
}
