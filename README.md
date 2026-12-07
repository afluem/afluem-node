# afluem

The TypeScript and Node.js SDK for [Afluem](https://github.com/afluem/afluem),
the self-hosted email platform. It sends email through your instance's `/v1`
API and verifies the webhooks the instance sends. It has no runtime
dependencies and uses only `fetch` and Web Crypto, so it also runs on Deno,
Bun and edge runtimes.

## Install

```sh
npm install afluem
```

## Quickstart

Create an API key under **Settings > API keys** in the console, then:

```sh
export AFLUEM_BASE_URL=https://mail.example.com
export AFLUEM_API_KEY=afl_k7m2q9xd_...
```

```ts
import { Afluem, APIError } from "afluem";

const afluem = new Afluem();

try {
  const result = await afluem.emails.send(
    {
      from: "Acme <billing@example.com>",
      to: ["ana@example.com", "bia@example.com"],
      subject: "Your invoice",
      html: "<p>Thanks for your order.</p>",
      text: "Thanks for your order.",
    },
    { idempotencyKey: "invoice-1042" },
  );
  console.log(result.data, result.suppressed, result.lastResponse.replayed);
} catch (error) {
  if (error instanceof APIError && error.code === "rate_limited") {
    console.error(`hourly limit reached; retry in ${error.retryAfter} seconds`);
  } else {
    throw error;
  }
}
```

`data` holds one queued message per recipient; `suppressed` lists the
recipients a suppression left out, with its `reason`. `lastResponse` holds
the HTTP status, the headers, the `Idempotency-Key` sent, and `replayed`,
which is `true` when the instance answered with the stored answer of an
earlier send with the same key.

Every send carries an `Idempotency-Key`: the `idempotencyKey` you pass, or a
UUID v4 the SDK generates for the call. A repeat with the same key within 24
hours queues nothing. Pass your own key, such as the invoice id, to make a
send safe to repeat across processes. A key must be 1 to 256 visible ASCII
characters (0x20 to 0x7E); any other key throws a `TypeError` before a
request is sent.

## Errors

Every error extends `AfluemError`:

| Class | When | Fields |
| --- | --- | --- |
| `APIError` | The instance answered with a non-2xx status. | `status`, `code`, `title`, `detail`, `retryAfter` (seconds), `headers` |
| `APIConnectionError` | No answer: the connection failed or broke. | `cause` |
| `APITimeoutError` | No answer within the timeout; extends `APIConnectionError`. | |

Branch on `code`, such as `rate_limited` or `pool_not_found`; `title` and
`detail` are for people. New codes may appear, so keep a default branch.
`code` is `null` when the answer is not `application/problem+json`, such as
a proxy's 502 page; the message is then `<status>: <title>`, with the HTTP
reason as `title`. A redirect is not followed, so the API key never travels
to another URL: a 3xx answer is an `APIError` with that status. A bad
argument, such as an invalid `idempotencyKey` or webhook secret, throws a
`TypeError` and is never retried. The codes are listed in your instance's docs under **Guides > Errors**.

## Retries and timeouts

A failed attempt is retried at most twice when it got no answer or a 408,
409, 429, 500, 502, 503 or 504 (except 503 `secret_key_missing`). The wait
is 0.5 s doubling up to 8 s, less up to 25% jitter, or `Retry-After` when
the answer has it. A `Retry-After` over 60 seconds is thrown at once, so a
key's hourly limit does not block the call. The `Idempotency-Key` is the
same on every attempt, so a retry never queues twice.

Each attempt times out after 30 seconds, measured over the whole attempt:
connecting, sending, and reading the full answer. Set `timeout` (milliseconds) and
`maxRetries` on the client, `new Afluem({ timeout: 10_000, maxRetries: 0 })`,
or in the options of one call, `{ timeout, maxRetries, signal }`. The
`signal`, an `AbortSignal`, ends the whole call, retry waits included, and
the call throws its reason.

## Webhooks

An endpoint in the `afluem` format receives requests signed under
[Standard Webhooks](https://www.standardwebhooks.com/). `verifyWebhook`
needs no client: it checks the signature with the endpoint's secret and
returns the event. Pass the raw body, before any JSON parsing. With
`node:http`:

```ts
import { createServer } from "node:http";
import { verifyWebhook, WebhookVerificationError } from "afluem";

const secret = process.env.AFLUEM_WEBHOOK_SECRET;
if (!secret) {
  throw new Error("set AFLUEM_WEBHOOK_SECRET to the endpoint's signing secret");
}

createServer(async (req, res) => {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(chunk as Buffer);
  }
  try {
    const event = await verifyWebhook(Buffer.concat(chunks), req.headers, secret);
    console.log(event.type, event.data.recipient);
    res.writeHead(204).end();
  } catch (error) {
    res.writeHead(error instanceof WebhookVerificationError ? 400 : 500).end();
  }
}).listen(3000);
```

In a handler that gets a `Request` (Next.js route handlers, Hono, Workers):

```ts
import { verifyWebhook, WebhookVerificationError } from "afluem";

export async function POST(request: Request): Promise<Response> {
  try {
    const event = await verifyWebhook(
      await request.text(),
      request.headers,
      process.env.AFLUEM_WEBHOOK_SECRET ?? "",
    );
    console.log(event.type, event.data.recipient);
    return new Response(null, { status: 204 });
  } catch (error) {
    if (error instanceof WebhookVerificationError) {
      return new Response(null, { status: 400 });
    }
    throw error;
  }
}
```

`WebhookVerificationError` means a `webhook-*` header is missing, the
timestamp is more than 5 minutes from now, no signature matches, or the
signed body is not JSON (`cause` holds the parse error). An empty or
non-base64 secret throws a `TypeError` instead: it is a setup error, not a
bad request.

## Self-hosted base URL

There is no default base URL: every Afluem instance is self-hosted, so the
SDK cannot guess yours. Pass `baseUrl`, your instance's origin with or
without a trailing slash, or set `AFLUEM_BASE_URL`; the constructor throws
when neither is set. The key goes only in `Authorization: Bearer <key>`,
and `String(afluem)` masks it as `afl_k7m2q9xd_...`.

## Requirements

Node.js 22.12 or later, which loads the package with `import` or
`require`. The package is ESM only.

## License

[Apache-2.0](LICENSE)
