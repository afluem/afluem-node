const assert = require("node:assert/strict");
const { Afluem, APIError, VERSION } = require("afluem");

async function main() {
  const afluem = new Afluem({
    apiKey: "afl_smoke_key",
    baseUrl: "https://mail.example.com",
    fetch: async () =>
      Response.json(
        {
          type: "about:blank",
          title: "Unprocessable Content",
          status: 422,
          code: "pool_not_found",
        },
        { status: 422, headers: { "Content-Type": "application/problem+json" } },
      ),
  });
  const error = await afluem.emails
    .send({
      from: "billing@example.com",
      to: ["ana@example.com"],
      subject: "Smoke",
      text: "ok",
      ip_pool: "bulk",
    })
    .catch((e) => e);
  assert.ok(error instanceof APIError);
  assert.equal(error.code, "pool_not_found");
  console.log(`cjs ok: afluem ${VERSION} on node ${process.version}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
