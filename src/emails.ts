import type { Answer, Call, RequestOptions } from "./client.ts";

/** @internal */
export const emailRequestCategories = ["transactional", "marketing"] as const;

/** @internal */
export const suppressionReasons = ["hard_bounce", "complaint", "manual"] as const;

/**
 * `transactional` ignores suppressions that stop only marketing mail;
 * `marketing` respects them. Suppressions that stop all mail apply to both.
 */
export type EmailRequestCategory = (typeof emailRequestCategories)[number] | (string & {});

/**
 * Why a recipient was left out: `hard_bounce` (the address or its domain does
 * not exist), `complaint` (the recipient reported a message as spam) or
 * `manual` (a person or an agent added it). Other values may appear.
 */
export type SuppressionReason = (typeof suppressionReasons)[number] | (string & {});

/** The body of `POST /v1/emails`. At least one of `html` and `text` is required. */
export interface EmailRequest {
  /**
   * The sender, as an address or `"Name <address>"`. Its domain must be a
   * sending domain of the instance, or a subdomain of one.
   */
  from: string;
  /** 1 to 50 recipients, all named in the To header; each is queued as its own message. */
  to: string[];
  /** 1 to 998 characters. */
  subject: string;
  html?: string;
  /** With `html`, the message carries both as multipart/alternative. */
  text?: string;
  /** The address replies go to. */
  reply_to?: string;
  /** Extra headers: names starting with `X-`, `List-Unsubscribe` and `List-Unsubscribe-Post` only. */
  headers?: Record<string, string>;
  /** `transactional` when absent. */
  category?: EmailRequestCategory;
  /** A suppression for this topic stops the message. */
  topic?: string;
  /** The IP pool to send through; the default pool when absent. An unknown name fails with code `pool_not_found`. */
  ip_pool?: string;
}

/** A message queued for one recipient. */
export interface QueuedEmail {
  /** The message id (UUID), as the console's Messages page shows it. */
  id: string;
  to: string;
}

/** A recipient left out by a suppression. */
export interface SuppressedRecipient {
  to: string;
  reason: SuppressionReason;
}

/** The HTTP answer behind a result. */
export interface LastResponse {
  status: number;
  headers: Headers;
  /** The `Idempotency-Key` sent: the caller's, or the UUID v4 the SDK generated. */
  idempotencyKey: string;
  /** `true` when `Idempotent-Replayed: true` marks the stored answer of an earlier send with the same key; nothing was queued this time. */
  replayed: boolean;
}

/** The answer of `emails.send`. */
export interface EmailQueued {
  /** One queued message per recipient that was not suppressed. */
  data: QueuedEmail[];
  /** The recipients left out. */
  suppressed: SuppressedRecipient[];
  /** Not enumerable, so `JSON.stringify` of the result gives the body only. */
  readonly lastResponse: LastResponse;
}

/** Send email. */
export class Emails {
  readonly #request: (call: Call, options: RequestOptions) => Promise<Answer>;

  /** @internal */
  constructor(request: (call: Call, options: RequestOptions) => Promise<Answer>) {
    this.#request = request;
  }

  /**
   * Queues one message per recipient, signed with the DKIM key of the From
   * domain, and answers before delivery. Suppressed recipients are left out
   * and listed; when every recipient is suppressed nothing is queued and the
   * call fails with status 422. Every call carries an `Idempotency-Key`, so
   * a retry never queues twice.
   *
   * @example
   * ```ts
   * const { data } = await afluem.emails.send(
   *   { from: "Acme <billing@example.com>", to: ["ana@example.com"], subject: "Hi", text: "Hello" },
   *   { idempotencyKey: "invoice-1042" },
   * );
   * ```
   *
   * @throws {TypeError} when `idempotencyKey` is not 1 to 256 visible ASCII characters, or the API
   *   key is not a valid header value; nothing is sent.
   * @throws {APIError} on a non-2xx answer, such as `rate_limited` with `retryAfter`; a redirect
   *   is not followed and is an `APIError` with its 3xx status.
   * @throws {APITimeoutError} when the last attempt took longer than its timeout.
   * @throws {APIConnectionError} when the instance cannot be reached.
   */
  async send(email: EmailRequest, options: RequestOptions = {}): Promise<EmailQueued> {
    const idempotencyKey = options.idempotencyKey ?? crypto.randomUUID();
    if (!/^[\x20-\x7e]{1,256}$/.test(idempotencyKey)) {
      throw new TypeError(
        "emails.send: idempotencyKey must be 1 to 256 visible ASCII characters (0x20 to 0x7E)",
      );
    }
    const { body, response } = await this.#request(
      {
        method: "POST",
        path: "/v1/emails",
        body: email,
        headers: { "Idempotency-Key": idempotencyKey },
      },
      options,
    );
    const lastResponse: LastResponse = {
      status: response.status,
      headers: response.headers,
      idempotencyKey,
      replayed: response.headers.get("idempotent-replayed") === "true",
    };
    return Object.defineProperty(body as EmailQueued, "lastResponse", { value: lastResponse });
  }
}
