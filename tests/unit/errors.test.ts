import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { describe, it } from "node:test";
import {
  Afluem,
  AfluemError,
  APIConnectionError,
  APIError,
  APITimeoutError,
} from "../../src/index.ts";
import { fakeFetch, problem, refused } from "../helpers/fetch.ts";
import { apiKey, baseUrl, email, queued } from "../helpers/fixtures.ts";

describe("errors", () => {
  it("reads the problem details of a non-2xx answer", async () => {
    const { fetch } = fakeFetch(
      problem(422, "pool_not_found", { "X-Trace": "t-1" }, "no pool named bulk"),
    );
    const error = await new Afluem({ apiKey, baseUrl, fetch }).emails
      .send({ ...email, ip_pool: "bulk" })
      .catch((e: unknown) => e);
    assert.ok(error instanceof APIError);
    assert.ok(error instanceof AfluemError);
    assert.equal(error.name, "APIError");
    assert.equal(error.status, 422);
    assert.equal(error.code, "pool_not_found");
    assert.equal(error.title, "title 422");
    assert.equal(error.detail, "no pool named bulk");
    assert.equal(error.retryAfter, null);
    assert.equal(error.headers.get("x-trace"), "t-1");
    assert.equal(error.message, "422 pool_not_found: no pool named bulk");
  });

  it("uses the title when there is no detail, and keeps a code the SDK does not know", async () => {
    const { fetch } = fakeFetch(problem(400, "brand_new_code"));
    const error = await new Afluem({ apiKey, baseUrl, fetch }).emails.send(email).catch((e) => e);
    assert.equal(error.code, "brand_new_code");
    assert.equal(error.detail, null);
    assert.equal(error.message, "400 brand_new_code: title 400");
  });

  it("reads Retry-After in whole seconds and ignores any other form", async () => {
    const { fetch } = fakeFetch(
      problem(429, "rate_limited", { "Retry-After": "120" }),
      problem(429, "rate_limited", { "Retry-After": "Wed, 21 Oct 2026 07:28:00 GMT" }),
    );
    const afluem = new Afluem({ apiKey, baseUrl, fetch, maxRetries: 0 });
    assert.equal((await afluem.emails.send(email).catch((e) => e)).retryAfter, 120);
    assert.equal((await afluem.emails.send(email).catch((e) => e)).retryAfter, null);
  });

  it("gives a non-JSON answer, such as a proxy's 502 page, a null code and the reason as title", async () => {
    const { fetch } = fakeFetch(
      () =>
        new Response("<h1>Bad Gateway</h1>", {
          status: 502,
          statusText: "Bad Gateway",
          headers: { "Content-Type": "text/html" },
        }),
    );
    const error = await new Afluem({ apiKey, baseUrl, fetch, maxRetries: 0 }).emails
      .send(email)
      .catch((e) => e);
    assert.ok(error instanceof APIError);
    assert.equal(error.code, null);
    assert.equal(error.title, "Bad Gateway");
    assert.equal(error.message, "502: Bad Gateway");
  });

  it("reads problem details only from application/problem+json, parameters allowed", async () => {
    const body = JSON.stringify({
      title: "Upstream timeout",
      status: 504,
      code: "gateway_timeout",
    });
    const { fetch } = fakeFetch(
      () =>
        new Response(body, {
          status: 504,
          statusText: "Gateway Timeout",
          headers: { "Content-Type": "application/json" },
        }),
      () =>
        new Response(body, {
          status: 504,
          headers: { "Content-Type": "Application/Problem+JSON; charset=utf-8" },
        }),
    );
    const afluem = new Afluem({ apiKey, baseUrl, fetch, maxRetries: 0 });
    const plain = await afluem.emails.send(email).catch((e) => e);
    assert.equal(plain.code, null);
    assert.equal(plain.title, "Gateway Timeout");
    assert.equal(plain.message, "504: Gateway Timeout");
    const problemDetails = await afluem.emails.send(email).catch((e) => e);
    assert.equal(problemDetails.code, "gateway_timeout");
    assert.equal(problemDetails.title, "Upstream timeout");
  });

  it("does not follow a 307, so the key never reaches the Location", async () => {
    const paths: string[] = [];
    const server = createServer((request, response) => {
      paths.push(request.url ?? "");
      if (request.url === "/v1/emails") {
        response.writeHead(307, { Location: "/elsewhere" }).end();
      } else {
        response.writeHead(202, { "Content-Type": "application/json" }).end(JSON.stringify(queued));
      }
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    try {
      const { port } = server.address() as AddressInfo;
      const error = await new Afluem({ apiKey, baseUrl: `http://127.0.0.1:${port}` }).emails
        .send(email)
        .catch((e: unknown) => e);
      assert.ok(error instanceof APIError);
      assert.equal(error.status, 307);
      assert.deepEqual(paths, ["/v1/emails"]);
    } finally {
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it("keeps the fetch error as the cause of a connection error", async () => {
    const { fetch } = fakeFetch(refused);
    const error = await new Afluem({ apiKey, baseUrl, fetch, maxRetries: 0 }).emails
      .send(email)
      .catch((e) => e);
    assert.ok(error instanceof APIConnectionError);
    assert.ok(!(error instanceof APITimeoutError));
    assert.equal((error.cause as Error).message, "fetch failed");
  });

  it("throws AfluemError with the cause for a 2xx answer that is not JSON", async () => {
    const { fetch, sent } = fakeFetch(() => new Response("<html>", { status: 200 }));
    const error = await new Afluem({ apiKey, baseUrl, fetch }).emails.send(email).catch((e) => e);
    assert.equal(error.constructor, AfluemError);
    assert.ok(error.cause instanceof SyntaxError);
    assert.equal(sent.length, 1);
  });
});
