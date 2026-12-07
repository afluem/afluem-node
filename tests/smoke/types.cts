import { Afluem, type EmailQueued } from "afluem";

const afluem = new Afluem({ apiKey: "afl_x_y", baseUrl: "https://mail.example.com" });
const sent: Promise<EmailQueued> = afluem.emails.send({
  from: "billing@example.com",
  to: ["ana@example.com"],
  subject: "Hi",
  text: "Hello",
});
void sent;
