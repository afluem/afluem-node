import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import { verifyWebhook, WebhookVerificationError } from "../../src/index.ts";

const vector = {
  secret: "whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw",
  id: "msg_p5jXN8AQM9LWM0D4loKWxJek",
  timestamp: 1614265330,
  body: '{"test": 2432232314}',
  signature: "v1,g0hM9SsE+OTPJTGt/tmIKtSyZlE3uFJELVlNIOLJ1OE=",
};

function headersOf(signature = vector.signature, timestamp = vector.timestamp) {
  return {
    "webhook-id": vector.id,
    "webhook-timestamp": String(timestamp),
    "webhook-signature": signature,
  };
}

function sign(timestamp: number, body: string, secret = vector.secret): string {
  const key = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
  const mac = createHmac("sha256", key).update(`${vector.id}.${timestamp}.${body}`);
  return `v1,${mac.digest("base64")}`;
}

describe("verifyWebhook", () => {
  beforeEach(() => {
    mock.timers.enable({ apis: ["Date"], now: vector.timestamp * 1000 });
  });

  afterEach(() => {
    mock.timers.reset();
  });

  it("accepts the Standard Webhooks test vector", async () => {
    assert.deepEqual(await verifyWebhook(vector.body, headersOf(), vector.secret), {
      test: 2432232314,
    });
  });

  it("returns the event of an afluem-format body given as bytes", async () => {
    const body = JSON.stringify({
      type: "message.delivered",
      timestamp: "2021-02-25T15:02:10Z",
      data: {
        event_id: "1042",
        message_id: "0193a5c4-1b2e-7c3d-8e4f-5a6b7c8d9e0f",
        recipient: "ana@example.com",
        reply: { code: 250, enhanced: "2.0.0", text: "OK", server: "mx.example.com" },
      },
    });
    const event = await verifyWebhook(
      new TextEncoder().encode(body),
      headersOf(sign(vector.timestamp, body)),
      vector.secret,
    );
    assert.equal(event.type, "message.delivered");
    assert.equal(event.data.recipient, "ana@example.com");
    assert.equal(event.data.reply?.code, 250);
  });

  it("reads header names in any case, from Headers or a Node header record", async () => {
    const fromHeaders = new Headers({
      "Webhook-Id": vector.id,
      "Webhook-Timestamp": String(vector.timestamp),
      "Webhook-Signature": vector.signature,
    });
    const fromRecord = {
      "WEBHOOK-ID": [vector.id],
      "Webhook-Timestamp": String(vector.timestamp),
      "webhook-signature": vector.signature,
    };
    await verifyWebhook(vector.body, fromHeaders, vector.secret);
    await verifyWebhook(vector.body, fromRecord, vector.secret);
  });

  it("passes when any of several signatures matches", async () => {
    const other = sign(
      vector.timestamp,
      vector.body,
      "whsec_AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=",
    );
    const signatures = `${other} v2,abc v1,*** ${vector.signature}`;
    await verifyWebhook(vector.body, headersOf(signatures), vector.secret);
  });

  it("passes when the matching signature comes first, followed by a wrong one", async () => {
    const wrong = sign(
      vector.timestamp,
      vector.body,
      "whsec_AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=",
    );
    const event = await verifyWebhook(
      vector.body,
      headersOf(`${vector.signature} ${wrong}`),
      vector.secret,
    );
    assert.deepEqual(event, { test: 2432232314 });
  });

  it("refuses a correctly signed body that is not JSON, keeping the parse error as cause", async () => {
    const body = "not json";
    const error = await verifyWebhook(
      body,
      headersOf(sign(vector.timestamp, body)),
      vector.secret,
    ).catch((e: unknown) => e);
    assert.ok(error instanceof WebhookVerificationError);
    assert.ok(error.cause instanceof SyntaxError);
  });

  const refused: [string, () => Promise<unknown>][] = [
    ["a tampered body", () => verifyWebhook('{"test": 2432232315}', headersOf(), vector.secret)],
    [
      "another secret",
      () =>
        verifyWebhook(
          vector.body,
          headersOf(),
          "whsec_AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=",
        ),
    ],
    [
      "a timestamp 6 minutes old",
      () =>
        verifyWebhook(
          vector.body,
          headersOf(sign(vector.timestamp - 360, vector.body), vector.timestamp - 360),
          vector.secret,
        ),
    ],
    [
      "a timestamp 6 minutes ahead",
      () =>
        verifyWebhook(
          vector.body,
          headersOf(sign(vector.timestamp + 360, vector.body), vector.timestamp + 360),
          vector.secret,
        ),
    ],
    [
      "a timestamp that is not Unix seconds",
      () =>
        verifyWebhook(vector.body, { ...headersOf(), "webhook-timestamp": "soon" }, vector.secret),
    ],
    [
      "a missing webhook-signature",
      () =>
        verifyWebhook(
          vector.body,
          { "webhook-id": vector.id, "webhook-timestamp": String(vector.timestamp) },
          vector.secret,
        ),
    ],
  ];
  for (const [name, verify] of refused) {
    it(`refuses ${name}`, async () => {
      await assert.rejects(verify(), WebhookVerificationError);
    });
  }

  it("accepts a timestamp exactly 5 minutes old", async () => {
    const at = vector.timestamp - 300;
    await verifyWebhook(vector.body, headersOf(sign(at, vector.body), at), vector.secret);
  });

  it("asks for the raw body when given parsed JSON", async () => {
    await assert.rejects(verifyWebhook(JSON.parse(vector.body), headersOf(), vector.secret), {
      name: "TypeError",
      message: /raw body/,
    });
  });

  it("refuses an empty or non-base64 secret as a programming error", async () => {
    await assert.rejects(verifyWebhook(vector.body, headersOf(), ""), TypeError);
    await assert.rejects(verifyWebhook(vector.body, headersOf(), "whsec_"), TypeError);
    await assert.rejects(verifyWebhook(vector.body, headersOf(), "whsec_***"), TypeError);
  });

  it("refuses a bad secret as a programming error even when the headers are missing", async () => {
    await assert.rejects(verifyWebhook(vector.body, {}, "whsec_***"), TypeError);
  });
});
