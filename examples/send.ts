import { Afluem } from "afluem";

const afluem = new Afluem();

const { data } = await afluem.emails.send({
  from: "Acme <onboarding@example.com>",
  to: ["ana@example.com"],
  subject: "Hello from Afluem",
  html: "<p>It works.</p>",
});

console.log(data[0]?.id);
