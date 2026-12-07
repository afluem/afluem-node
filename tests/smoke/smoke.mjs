import assert from "node:assert/strict";
import { Afluem, APIError, VERSION, verifyWebhook } from "afluem";

const afluem = new Afluem({
  apiKey: "afl_smoke_key",
  baseUrl: "https://mail.example.com/",
  fetch: async (input, init) => {
    assert.equal(String(input), "https://mail.example.com/v1/emails");
    assert.equal(
      new Headers(init.headers).get("user-agent"),
      `afluem-node/${VERSION} node/${process.versions.node}`,
    );
    return Response.json(
      {
        data: [{ id: "0193a5c4-1b2e-7c3d-8e4f-5a6b7c8d9e0f", to: "ana@example.com" }],
        suppressed: [],
      },
      { status: 202 },
    );
  },
});
const result = await afluem.emails.send({
  from: "billing@example.com",
  to: ["ana@example.com"],
  subject: "Smoke",
  text: "ok",
});
assert.equal(result.data[0].to, "ana@example.com");
assert.equal(typeof APIError, "function");
await assert.rejects(
  verifyWebhook(
    "{}",
    { "webhook-id": "a", "webhook-timestamp": "1", "webhook-signature": "v1,x" },
    "whsec_AAAA",
  ),
  { name: "WebhookVerificationError" },
);
console.log(`esm ok: afluem ${VERSION} on node ${process.version}`);
