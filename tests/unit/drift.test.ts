import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { emailRequestCategories, suppressionReasons } from "../../src/emails.ts";
import type { EmailQueued, QueuedEmail, SuppressedRecipient } from "../../src/index.ts";
import { webhookEventTypes } from "../../src/webhooks.ts";
import { fullEmail } from "../helpers/fixtures.ts";
import { apiKeyOperations, schema } from "../helpers/spec.ts";

const implemented = [{ operationId: "sendEmail", method: "POST", path: "/v1/emails" }];

const emailQueuedFields = { data: true, suppressed: true } satisfies Record<
  keyof Omit<EmailQueued, "lastResponse">,
  true
>;
const queuedEmailFields = { id: true, to: true } satisfies Record<keyof QueuedEmail, true>;
const suppressedRecipientFields = { to: true, reason: true } satisfies Record<
  keyof SuppressedRecipient,
  true
>;

function properties(name: string): string[] {
  return Object.keys(schema(name).properties ?? {}).sort();
}

describe("drift from openapi/openapi.yaml", () => {
  it("implements exactly the operations an API key may call", () => {
    assert.deepEqual(apiKeyOperations(), implemented);
  });

  it("sends every property of EmailRequest", () => {
    assert.deepEqual(Object.keys(fullEmail).sort(), properties("EmailRequest"));
  });

  it("types every property of EmailQueued, QueuedEmail and SuppressedRecipient", () => {
    assert.deepEqual(Object.keys(emailQueuedFields).sort(), properties("EmailQueued"));
    assert.deepEqual(Object.keys(queuedEmailFields).sort(), properties("QueuedEmail"));
    assert.deepEqual(
      Object.keys(suppressedRecipientFields).sort(),
      properties("SuppressedRecipient"),
    );
  });

  it("lists the contract's enum values", () => {
    assert.deepEqual(
      [...emailRequestCategories],
      schema("EmailRequest").properties?.category?.enum,
    );
    assert.deepEqual([...suppressionReasons], schema("SuppressionReason").enum);
    assert.deepEqual([...webhookEventTypes], schema("WebhookEventType").enum);
  });
});
