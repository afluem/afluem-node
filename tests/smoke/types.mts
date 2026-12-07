import { Afluem, APIError, type EmailQueued, verifyWebhook, type WebhookEvent } from "afluem";

const afluem = new Afluem({ apiKey: "afl_x_y", baseUrl: "https://mail.example.com" });
const sent: Promise<EmailQueued> = afluem.emails.send(
  { from: "billing@example.com", to: ["ana@example.com"], subject: "Hi", text: "Hello" },
  { idempotencyKey: "k", timeout: 10_000 },
);
const event: Promise<WebhookEvent> = verifyWebhook("{}", new Headers(), "whsec_AAAA");
const code: string | null = new APIError({
  status: 429,
  code: "rate_limited",
  title: "Too Many Requests",
  detail: null,
  retryAfter: 60,
  headers: new Headers(),
}).code;
void sent;
void event;
void code;
