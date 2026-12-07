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
