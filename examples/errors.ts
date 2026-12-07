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
