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
