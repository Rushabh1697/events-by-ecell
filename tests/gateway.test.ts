import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
test("hosted checkout and callback use the original transaction and signed fields", async () => {
  Object.assign(process.env, {
    DATABASE_URL: "postgres://localhost/unused",
    PAYU_KEY: "sandbox",
    PAYU_SALT: "test-salt",
    PAYU_MODE: "test",
    SITE_URL: "https://events.example.test",
  });
  const { checkout, validCallback } = await import("../app/payu");
  const { url, fields } = checkout(
    "order1",
    320,
    "Example",
    "guest@example.test",
    "9000000000",
  );
  const digest = (s: string) => createHash("sha512").update(s).digest("hex");
  assert.equal(url, "https://test.payu.in/_payment");
  assert.equal(
    fields.hash,
    digest(
      "sandbox|order1|320.00|Event Ticket|Example|guest@example.test|||||||||||test-salt",
    ),
  );
  const data = {
    ...fields,
    status: "success",
    hash: digest(
      "test-salt|success|||||||||||guest@example.test|Example|Event Ticket|320.00|order1|sandbox",
    ),
  };
  assert.ok(validCallback(data));
  assert.ok(!validCallback({ ...data, amount: "10.00" }));
});
