import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Afluem, APIConnectionError } from "../../src/index.ts";
import { fakeFetch, json } from "../helpers/fetch.ts";
import { apiKey, baseUrl, email, fullEmail, queued } from "../helpers/fixtures.ts";
import { checkAgainst } from "../helpers/spec.ts";

const uuidV4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe("emails.send", () => {
  it("posts every EmailRequest field under its wire name", async () => {
    const { fetch, sent } = fakeFetch(json(202, queued));
    await new Afluem({ apiKey, baseUrl, fetch }).emails.send(fullEmail);
    assert.equal(sent[0]?.method, "POST");
    assert.equal(sent[0]?.url, `${baseUrl}/v1/emails`);
    const body = JSON.parse(sent[0]?.body ?? "");
    assert.deepEqual(body, fullEmail);
    assert.deepEqual(checkAgainst("EmailRequest", body), []);
  });

  it("returns the body, with lastResponse kept out of its JSON", async () => {
    const { fetch } = fakeFetch(json(202, queued));
    const result = await new Afluem({ apiKey, baseUrl, fetch }).emails.send(email);
    assert.deepEqual(JSON.parse(JSON.stringify(result)), queued);
    assert.equal(result.lastResponse.status, 202);
    assert.equal(result.lastResponse.replayed, false);
  });

  it("keeps a suppression reason the SDK does not list", async () => {
    const { fetch } = fakeFetch(
      json(202, { data: [], suppressed: [{ to: "bia@example.com", reason: "new_reason" }] }),
    );
    const result = await new Afluem({ apiKey, baseUrl, fetch }).emails.send(email);
    assert.equal(result.suppressed[0]?.reason, "new_reason");
  });

  it("sends the caller's idempotency key and reports a replay", async () => {
    const { fetch, sent } = fakeFetch(json(202, queued, { "Idempotent-Replayed": "true" }));
    const result = await new Afluem({ apiKey, baseUrl, fetch }).emails.send(email, {
      idempotencyKey: "invoice-1042",
    });
    assert.equal(sent[0]?.headers.get("idempotency-key"), "invoice-1042");
    assert.equal(result.lastResponse.idempotencyKey, "invoice-1042");
    assert.equal(result.lastResponse.replayed, true);
  });

  it("generates a different UUID v4 key for each call without one", async () => {
    const { fetch, sent } = fakeFetch(json(202, queued), json(202, queued));
    const afluem = new Afluem({ apiKey, baseUrl, fetch });
    const first = await afluem.emails.send(email);
    await afluem.emails.send(email);
    const keys = sent.map((request) => request.headers.get("idempotency-key") ?? "");
    assert.match(keys[0] ?? "", uuidV4);
    assert.match(keys[1] ?? "", uuidV4);
    assert.notEqual(keys[0], keys[1]);
    assert.equal(first.lastResponse.idempotencyKey, keys[0]);
  });

  for (const idempotencyKey of ["", "k".repeat(257), "key\nInjected: 1", "key\u007f", "cl\u00e9"]) {
    it(`refuses the idempotency key ${JSON.stringify(idempotencyKey.slice(0, 16))} (${idempotencyKey.length} characters) before sending`, async () => {
      const { fetch, sent } = fakeFetch(json(202, queued));
      const afluem = new Afluem({ apiKey, baseUrl, fetch });
      await assert.rejects(afluem.emails.send(email, { idempotencyKey }), TypeError);
      assert.equal(sent.length, 0);
    });
  }

  it("accepts an idempotency key of every visible ASCII character, space included", async () => {
    const idempotencyKey = Array.from({ length: 0x5f }, (_, i) =>
      String.fromCharCode(0x20 + i),
    ).join("");
    const { fetch, sent } = fakeFetch(json(202, queued));
    await new Afluem({ apiKey, baseUrl, fetch }).emails.send(email, { idempotencyKey });
    assert.equal(sent[0]?.headers.get("idempotency-key"), idempotencyKey.trim());
  });

  it("refuses an API key that is not a valid header value without sending or retrying", async () => {
    let calls = 0;
    const fetch = async (input: string | URL | Request, init?: RequestInit) => {
      calls++;
      return globalThis.fetch(new Request(input, init));
    };
    const error = await new Afluem({ apiKey: "afl_k7m2q9xd_bad\nkey", baseUrl, fetch }).emails
      .send(email)
      .catch((e: unknown) => e);
    assert.ok(error instanceof TypeError);
    assert.ok(!(error instanceof APIConnectionError));
    assert.equal(calls, 0);
  });

  it("accepts an idempotency key of 256 characters", async () => {
    const { fetch, sent } = fakeFetch(json(202, queued));
    await new Afluem({ apiKey, baseUrl, fetch }).emails.send(email, {
      idempotencyKey: "k".repeat(256),
    });
    assert.equal(sent.length, 1);
  });
});
