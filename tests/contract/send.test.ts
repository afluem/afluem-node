import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Afluem, APIError } from "../../src/index.ts";

const baseUrl = process.env.AFLUEM_BASE_URL;
const apiKey = process.env.AFLUEM_API_KEY;
const from = process.env.AFLUEM_TEST_FROM ?? "billing@example.com";
const to = process.env.AFLUEM_TEST_TO;
const skip =
  !baseUrl || !apiKey ? "set AFLUEM_BASE_URL and AFLUEM_API_KEY to run against an instance" : false;

describe("against a running instance", { skip }, () => {
  it("refuses an unknown key with unauthenticated", async () => {
    const afluem = new Afluem({ baseUrl, apiKey: "afl_unknown0_notakey", maxRetries: 0 });
    const error = await afluem.emails
      .send({ from, to: ["ana@example.com"], subject: "x", text: "x" })
      .catch((e: unknown) => e);
    assert.ok(error instanceof APIError, String(error));
    assert.equal(error.status, 401);
    assert.equal(error.code, "unauthenticated");
  });

  it("refuses an empty subject with invalid_request", async () => {
    const error = await new Afluem({ baseUrl, apiKey }).emails
      .send({ from, to: ["ana@example.com"], subject: "", text: "x" })
      .catch((e: unknown) => e);
    assert.ok(error instanceof APIError, String(error));
    assert.equal(error.status, 400);
    assert.equal(error.code, "invalid_request");
  });

  it("replays a second send with the generated idempotency key", {
    skip: to ? false : "set AFLUEM_TEST_FROM and AFLUEM_TEST_TO to send a real message",
  }, async () => {
    const afluem = new Afluem({ baseUrl, apiKey });
    const email = {
      from,
      to: [to ?? ""],
      subject: "afluem-node contract test",
      text: "Sent by the afluem-node contract tests.",
    };
    const first = await afluem.emails.send(email);
    const { idempotencyKey } = first.lastResponse;
    const second = await afluem.emails.send(email, { idempotencyKey });
    assert.equal(first.lastResponse.replayed, false);
    assert.equal(second.lastResponse.replayed, true);
    assert.deepEqual(second.data, first.data);
  });
});
