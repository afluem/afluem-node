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
