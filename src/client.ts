import { Emails } from "./emails.ts";
import { AfluemError, APIConnectionError, APIError, APITimeoutError, apiError } from "./errors.ts";
import { VERSION } from "./version.ts";

/** Options of `new Afluem()`. */
export interface AfluemOptions {
  /** The API key, `afl_<prefix>_<secret>`. Defaults to `AFLUEM_API_KEY`. */
  apiKey?: string | undefined;
  /**
   * The instance's origin, such as `https://mail.example.com`, with or without
   * a trailing slash. Defaults to `AFLUEM_BASE_URL`; there is no default
   * instance.
   */
  baseUrl?: string | undefined;
  /** Milliseconds each attempt may take before it fails with `APITimeoutError`. 30000 by default. */
  timeout?: number | undefined;
  /** Retries after a failed attempt. 2 by default; 0 turns retries off. */
  maxRetries?: number | undefined;
  /** The `fetch` to send requests with. The global `fetch` by default. */
  fetch?: typeof fetch | undefined;
}

/** Options of one call, over the client's. */
export interface RequestOptions {
  /**
   * Sent as `Idempotency-Key`, 1 to 256 visible ASCII characters (space
   * included). A repeat within 24 hours
   * answers the first response without queuing again. Without it the SDK
   * sends a UUID v4, the same on every retry of the call.
   */
  idempotencyKey?: string | undefined;
  /** Milliseconds each attempt may take. */
  timeout?: number | undefined;
  /** Retries after a failed attempt; 0 turns retries off. */
  maxRetries?: number | undefined;
  /** Ends the call, retry waits included; the call throws the signal's reason. */
  signal?: AbortSignal | undefined;
}

/** @internal */
export interface Call {
  method: "POST";
  path: string;
  body: unknown;
  headers: Record<string, string>;
}

/** @internal */
export interface Answer {
  body: unknown;
  response: Response;
}

const retriedStatuses = new Set([408, 409, 429, 500, 502, 503, 504]);
const maxRetryAfterSeconds = 60;

/**
 * A client of one Afluem instance. One client is safe to share across
 * concurrent calls.
 *
 * @example
 * ```ts
 * import { Afluem } from "afluem";
 *
 * const afluem = new Afluem({ baseUrl: "https://mail.example.com", apiKey: process.env.AFLUEM_API_KEY });
 * ```
 */
export class Afluem {
  /** Send email. */
  readonly emails: Emails;
  readonly #apiKey: string;
  readonly #baseUrl: string;
  readonly #timeout: number;
  readonly #maxRetries: number;
  readonly #fetch: typeof fetch | undefined;
  readonly #userAgent: string;

  /**
   * @throws {TypeError} when the API key or the base URL is missing, or the
   *   base URL is not an http or https URL.
   */
  constructor(options: AfluemOptions = {}) {
    const apiKey = options.apiKey ?? env("AFLUEM_API_KEY");
    const baseUrl = options.baseUrl ?? env("AFLUEM_BASE_URL");
    if (!apiKey) {
      throw new TypeError("Afluem: pass apiKey or set AFLUEM_API_KEY");
    }
    if (!baseUrl) {
      throw new TypeError(
        "Afluem: pass baseUrl or set AFLUEM_BASE_URL to your instance, such as https://mail.example.com",
      );
    }
    if (!/^https?:\/\/[^/]/.test(baseUrl) || !URL.canParse(baseUrl)) {
      throw new TypeError(`Afluem: baseUrl ${JSON.stringify(baseUrl)} is not an http or https URL`);
    }
    this.#apiKey = apiKey;
    this.#baseUrl = baseUrl.replace(/\/+$/, "");
    this.#timeout = options.timeout ?? 30_000;
    this.#maxRetries = options.maxRetries ?? 2;
    this.#fetch = options.fetch;
    this.#userAgent = userAgent();
    this.emails = new Emails((call, callOptions) => this.#request(call, callOptions));
  }

  /** The client with its key masked, such as `Afluem(https://mail.example.com, afl_k7m2q9xd_...)`. */
  toString(): string {
    const prefix = /^afl_[^_]+_/.exec(this.#apiKey)?.[0] ?? "";
    return `Afluem(${this.#baseUrl}, ${prefix}...)`;
  }

  async #request(call: Call, options: RequestOptions): Promise<Answer> {
    const { signal } = options;
    const maxRetries = options.maxRetries ?? this.#maxRetries;
    const timeout = options.timeout ?? this.#timeout;
    const url = this.#baseUrl + call.path;
    const init: RequestInit = {
      method: call.method,
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${this.#apiKey}`,
        "Content-Type": "application/json",
        "User-Agent": this.#userAgent,
        ...call.headers,
      },
      body: JSON.stringify(call.body),
      redirect: "manual",
    };
    new Headers(init.headers);
    signal?.throwIfAborted();
    for (let attempt = 0; ; attempt++) {
      let error: APIError | APIConnectionError;
      try {
        return await this.#attempt(url, init, timeout, signal);
      } catch (thrown) {
        if (!(thrown instanceof APIError || thrown instanceof APIConnectionError)) {
          throw thrown;
        }
        error = thrown;
      }
      const delay = retryDelay(error, attempt);
      if (attempt >= maxRetries || delay === null) {
        throw error;
      }
      await sleep(delay, signal);
    }
  }

  async #attempt(
    url: string,
    init: RequestInit,
    timeout: number,
    callSignal: AbortSignal | undefined,
  ): Promise<Answer> {
    const timer = new AbortController();
    const id = setTimeout(
      () => timer.abort(new APITimeoutError(`no answer from ${url} within ${timeout} ms`)),
      timeout,
    );
    const signal = callSignal ? AbortSignal.any([callSignal, timer.signal]) : timer.signal;
    let response: Response;
    let text: string;
    try {
      response = await (this.#fetch ?? fetch)(url, { ...init, signal });
      text = await response.text();
    } catch (cause) {
      if (signal.aborted) {
        throw signal.reason;
      }
      throw new APIConnectionError(`no answer from ${url}`, { cause });
    } finally {
      clearTimeout(id);
    }
    if (!response.ok) {
      throw apiError(response, text);
    }
    try {
      return { body: JSON.parse(text), response };
    } catch (cause) {
      throw new AfluemError(`the ${response.status} answer from ${url} is not JSON`, { cause });
    }
  }
}

function retryDelay(error: APIError | APIConnectionError, attempt: number): number | null {
  if (error instanceof APIError) {
    if (!retriedStatuses.has(error.status) || error.code === "secret_key_missing") {
      return null;
    }
    if (error.retryAfter !== null) {
      return error.retryAfter <= maxRetryAfterSeconds ? error.retryAfter * 1000 : null;
    }
  }
  return Math.min(500 * 2 ** attempt, 8000) * (1 - Math.random() * 0.25);
}

function sleep(ms: number, signal: AbortSignal | undefined): Promise<void> {
  return new Promise((resolve, reject) => {
    const stop = () => {
      clearTimeout(id);
      reject(signal?.reason);
    };
    const id = setTimeout(() => {
      signal?.removeEventListener("abort", stop);
      resolve();
    }, ms);
    signal?.addEventListener("abort", stop, { once: true });
  });
}

type Process = { env?: Record<string, string | undefined>; versions?: { node?: string } };

function env(name: string): string | undefined {
  return (globalThis as { process?: Process }).process?.env?.[name] || undefined;
}

function userAgent(): string {
  const node = (globalThis as { process?: Process }).process?.versions?.node;
  return node ? `afluem-node/${VERSION} node/${node}` : `afluem-node/${VERSION}`;
}
