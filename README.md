# afluem

The TypeScript and Node.js SDK for [Afluem](https://github.com/afluem/afluem), the self-hosted email platform.

## Install

```sh
npm install afluem
```

Requires Node.js 22.12 or later. The SDK uses only `fetch` and Web Crypto, so Deno, Bun and edge runtimes work too.

## Usage

Create an API key in the console under Settings > API keys, then:

```sh
export AFLUEM_API_KEY=afl_...
export AFLUEM_BASE_URL=https://mail.example.com
```

```ts
import { Afluem } from "afluem";

const afluem = new Afluem();

const { data } = await afluem.emails.send({
  from: "Acme <onboarding@example.com>",
  to: ["ana@example.com"],
  subject: "Hello from Afluem",
  html: "<p>It works.</p>",
});

console.log(data[0]?.id);
```

Every instance is self-hosted, so there is no default base URL: set `AFLUEM_BASE_URL` or pass `baseUrl`.
A send retries at most twice with the same `Idempotency-Key`, so it never queues twice; pass `{ idempotencyKey }` as the second argument to make it safe to repeat across processes.

## Errors

```ts
import { Afluem, APIError } from "afluem";

const afluem = new Afluem();

try {
  await afluem.emails.send({
    from: "Acme <onboarding@example.com>",
    to: ["bia@example.com"],
    subject: "Hello from Afluem",
    html: "<p>It works.</p>",
  });
} catch (error) {
  if (!(error instanceof APIError)) throw error;
  console.error(error.status, error.code, error.detail);
}
```

Branch on `code`, such as `rate_limited` (with `retryAfter` in seconds) or `pool_not_found`. No answer throws `APIConnectionError`.

## Webhooks

Verify the raw body, before any JSON parsing, with the endpoint's signing secret:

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

## Documentation

Your instance serves the docs at `/docs/` and the API reference at `/docs/api-reference/`.
The [SDKs guide](https://github.com/afluem/afluem/blob/main/docs/src/content/docs/guides/sdks.mdx) lists the timeout and retry options, and the [errors guide](https://github.com/afluem/afluem/blob/main/docs/src/content/docs/guides/errors.mdx) every `code`.

## License

[Apache-2.0](LICENSE)
