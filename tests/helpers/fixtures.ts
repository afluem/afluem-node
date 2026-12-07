import type { EmailRequest } from "../../src/index.ts";
import { example, schema } from "./spec.ts";

export const apiKey = "afl_k7m2q9xd_5Jt0bX9qL2mN8pR4sT6vW1yZ3cE7gH0j";
export const baseUrl = "https://mail.example.com";

export const email: EmailRequest = {
  from: example("EmailRequest", "from"),
  to: ["ana@example.com"],
  subject: "Your invoice",
  html: "<p>Thanks for your order.</p>",
};

export const fullEmail: Required<EmailRequest> = {
  from: example("EmailRequest", "from"),
  to: ["ana@example.com", "bia@example.com"],
  subject: "Your invoice",
  html: "<p>Thanks for your order.</p>",
  text: "Thanks for your order.",
  reply_to: "tiago.ferraz@example.com",
  headers: { "X-Campaign": "invoices" },
  category: "marketing",
  topic: example("EmailRequest", "topic"),
  ip_pool: "default",
};

export const queued = {
  data: [{ id: "0193a5c4-1b2e-7c3d-8e4f-5a6b7c8d9e0f", to: "ana@example.com" }],
  suppressed: [{ to: "bia@example.com", reason: schema("SuppressionReason").enum?.[0] ?? "" }],
};
