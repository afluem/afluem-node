import { WebhookVerificationError } from "./errors.ts";

/** @internal */
export const webhookEventTypes = [
  "message.delivered",
  "message.deferred",
  "message.returned",
  "message.complained",
  "message.unsubscribed",
  "message.opened",
  "message.clicked",
] as const;

/** The type of a webhook event. Other values may appear. */
export type WebhookEventType = (typeof webhookEventTypes)[number] | (string & {});

/** The SMTP reply of a delivery, deferral or return. */
export interface WebhookReply {
  /** The SMTP reply code, such as 250. */
  code: number;
  /** The enhanced status code, such as `2.0.0`. */
  enhanced?: string;
  text?: string;
  /** The host name of the server that replied. */
  server?: string;
}

/**
 * The message fields of every event type, the reply of a delivery, deferral
 * or return, and the link, client and machine of an open or click.
 */
export interface WebhookEventData {
  event_id: string;
  message_id: string;
  recipient: string;
  from?: string;
  subject?: string;
  /** The Message-ID header of the message. */
  header_message_id?: string;
  reply?: WebhookReply;
  category?: string;
  bounce_type?: string;
  feedback_type?: string;
  /** The clicked link. */
  url?: string;
  /** The position of the clicked link in the message, from 0. */
  link?: number;
  user_agent?: string;
  ip?: string;
  machine?: string;
}

/** An event an endpoint in the `afluem` format receives. */
export interface WebhookEvent {
  type: WebhookEventType;
  /** When the event happened, RFC 3339. */
  timestamp: string;
  data: WebhookEventData;
}

const toleranceSeconds = 5 * 60;
const encoder = new TextEncoder();

/**
 * Checks that a webhook request was signed by the instance with the
 * endpoint's secret, under Standard Webhooks, and returns its event. Needs no
 * client.
 *
 * @param payload - The raw request body, exactly as received, before any JSON parsing.
 * @param headers - The request headers; `webhook-id`, `webhook-timestamp` and
 *   `webhook-signature` are read in any letter case.
 * @param secret - The endpoint's signing secret, `whsec_<base64>`.
 * @throws {TypeError} when the secret is empty or not base64, or the payload is not a string or
 *   bytes, before any header is read.
 * @throws {WebhookVerificationError} when a header is missing, the timestamp is
 *   more than 5 minutes from now, no signature matches, or the signed body is not JSON.
 *
 * @example
 * ```ts
 * const event = await verifyWebhook(await request.text(), request.headers, secret);
 * ```
 */
export async function verifyWebhook(
  payload: string | Uint8Array | ArrayBuffer,
  headers: Headers | Record<string, string | string[] | undefined>,
  secret: string,
): Promise<WebhookEvent> {
  if (
    typeof payload !== "string" &&
    !(payload instanceof Uint8Array) &&
    !(payload instanceof ArrayBuffer)
  ) {
    throw new TypeError(
      "verifyWebhook: pass the raw body as a string or bytes, before JSON parsing",
    );
  }
  const secretBytes = decodeBase64(secret.replace(/^whsec_/, ""));
  if (!secretBytes?.length) {
    throw new TypeError("verifyWebhook: the secret is not whsec_ followed by base64");
  }
  const id = header(headers, "webhook-id");
  const timestamp = header(headers, "webhook-timestamp");
  const signature = header(headers, "webhook-signature");
  if (id === undefined || timestamp === undefined || signature === undefined) {
    throw new WebhookVerificationError(
      "missing webhook-id, webhook-timestamp or webhook-signature",
    );
  }
  if (!/^\d+$/.test(timestamp)) {
    throw new WebhookVerificationError("webhook-timestamp is not a Unix time in seconds");
  }
  if (Math.abs(Date.now() / 1000 - Number(timestamp)) > toleranceSeconds) {
    throw new WebhookVerificationError("webhook-timestamp is more than 5 minutes from now");
  }

  const key = await crypto.subtle.importKey(
    "raw",
    secretBytes,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"],
  );
  const body = typeof payload === "string" ? encoder.encode(payload) : new Uint8Array(payload);
  const prefix = encoder.encode(`${id}.${timestamp}.`);
  const signed = new Uint8Array(prefix.length + body.length);
  signed.set(prefix);
  signed.set(body, prefix.length);
  for (const entry of signature.split(" ")) {
    const expected = entry.startsWith("v1,") ? decodeBase64(entry.slice(3)) : undefined;
    if (expected && (await crypto.subtle.verify("HMAC", key, expected, signed))) {
      try {
        return JSON.parse(new TextDecoder().decode(body)) as WebhookEvent;
      } catch (cause) {
        throw new WebhookVerificationError("the signed body is not JSON", { cause });
      }
    }
  }
  throw new WebhookVerificationError("no signature matches");
}

function header(
  headers: Headers | Record<string, string | string[] | undefined>,
  name: string,
): string | undefined {
  if (typeof headers.get === "function") {
    return (headers as Headers).get(name) ?? undefined;
  }
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === name) {
      return Array.isArray(value) ? value[0] : value;
    }
  }
  return undefined;
}

function decodeBase64(value: string): Uint8Array<ArrayBuffer> | undefined {
  try {
    return Uint8Array.from(atob(value), (char) => char.charCodeAt(0));
  } catch {
    return undefined;
  }
}
