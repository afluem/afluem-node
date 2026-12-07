export { Afluem, type AfluemOptions, type RequestOptions } from "./client.ts";
export type {
  EmailQueued,
  EmailRequest,
  EmailRequestCategory,
  Emails,
  LastResponse,
  QueuedEmail,
  SuppressedRecipient,
  SuppressionReason,
} from "./emails.ts";
export {
  AfluemError,
  APIConnectionError,
  APIError,
  APITimeoutError,
  WebhookVerificationError,
} from "./errors.ts";
export { VERSION } from "./version.ts";
export {
  verifyWebhook,
  type WebhookEvent,
  type WebhookEventData,
  type WebhookEventType,
  type WebhookReply,
} from "./webhooks.ts";
