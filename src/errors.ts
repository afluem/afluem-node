/** The base of every error the SDK throws, so one `instanceof` check catches them all. */
export class AfluemError extends Error {
  override readonly name: string = "AfluemError";
}

/**
 * A non-2xx answer from the instance, read from its RFC 9457 problem details.
 *
 * @example
 * ```ts
 * try {
 *   await afluem.emails.send(email);
 * } catch (error) {
 *   if (error instanceof APIError && error.code === "rate_limited") {
 *     console.log(`retry in ${error.retryAfter} seconds`);
 *   }
 * }
 * ```
 */
export class APIError extends AfluemError {
  override readonly name: string = "APIError";
  /** The HTTP status code. */
  readonly status: number;
  /**
   * The contract's snake_case error code, stable across releases; new codes
   * may appear. `null` when the answer is not `application/problem+json`,
   * such as a proxy's HTML page.
   */
  readonly code: string | null;
  /** A short summary of the problem type, or the HTTP reason phrase. */
  readonly title: string;
  /** What happened in this occurrence, for people; `null` when absent. */
  readonly detail: string | null;
  /** Seconds the `Retry-After` header asks to wait; `null` when absent or not whole seconds. */
  readonly retryAfter: number | null;
  /** The response headers. */
  readonly headers: Headers;

  constructor(fields: {
    status: number;
    code: string | null;
    title: string;
    detail: string | null;
    retryAfter: number | null;
    headers: Headers;
  }) {
    super(
      `${fields.status}${fields.code ? ` ${fields.code}` : ""}: ${fields.detail ?? fields.title}`,
    );
    this.status = fields.status;
    this.code = fields.code;
    this.title = fields.title;
    this.detail = fields.detail;
    this.retryAfter = fields.retryAfter;
    this.headers = fields.headers;
  }
}

/** The request got no answer: the connection failed or broke. `cause` holds the underlying error. */
export class APIConnectionError extends AfluemError {
  override readonly name: string = "APIConnectionError";
}

/** An attempt got no answer within the timeout. */
export class APITimeoutError extends APIConnectionError {
  override readonly name: string = "APITimeoutError";
}

/** A webhook request is not signed with the secret, lacks a `webhook-*` header, or is too old. */
export class WebhookVerificationError extends AfluemError {
  override readonly name: string = "WebhookVerificationError";
}

/** @internal */
export function apiError(response: Response, body: string): APIError {
  const mediaType = response.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
  const problem = mediaType === "application/problem+json" ? parseObject(body) : {};
  const retryAfter = response.headers.get("retry-after")?.trim() ?? "";
  return new APIError({
    status: response.status,
    code: stringOrNull(problem.code),
    title: stringOrNull(problem.title) ?? (response.statusText || `HTTP ${response.status}`),
    detail: stringOrNull(problem.detail),
    retryAfter: /^\d+$/.test(retryAfter) ? Number(retryAfter) : null,
    headers: response.headers,
  });
}

function parseObject(body: string): Record<string, unknown> {
  try {
    const value: unknown = JSON.parse(body);
    return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function stringOrNull(value: unknown): string | null {
  return typeof value === "string" && value !== "" ? value : null;
}
