import assert from "node:assert/strict";
import { afterEach, describe, it, mock } from "node:test";
import { Afluem, APIConnectionError, APIError, APITimeoutError } from "../../src/index.ts";
import { type Answer, fakeFetch, hang, json, problem, refused, settle } from "../helpers/fetch.ts";
import { apiKey, baseUrl, email, queued } from "../helpers/fixtures.ts";

const now = { "Retry-After": "0" };

describe("retries", () => {
  afterEach(() => {
    mock.timers.reset();
    mock.restoreAll();
  });

  for (const status of [408, 409, 429, 500, 502, 503, 504]) {
    it(`retries ${status} with the same request and idempotency key`, async () => {
      const { fetch, sent } = fakeFetch(problem(status, "x", now), json(202, queued));
      const result = await new Afluem({ apiKey, baseUrl, fetch }).emails.send(email);
      assert.equal(sent.length, 2);
      assert.equal(sent[1]?.body, sent[0]?.body);
      assert.equal(
        sent[1]?.headers.get("idempotency-key"),
        sent[0]?.headers.get("idempotency-key"),
      );
      assert.equal(result.lastResponse.idempotencyKey, sent[0]?.headers.get("idempotency-key"));
    });
  }

  for (const [status, code] of [
    [400, "invalid_request"],
    [401, "unauthenticated"],
    [413, "payload_too_large"],
    [422, "unprocessable"],
    [503, "secret_key_missing"],
  ] as const) {
    it(`does not retry ${status} ${code}`, async () => {
      const { fetch, sent } = fakeFetch(problem(status, code, now), json(202, queued));
      await assert.rejects(new Afluem({ apiKey, baseUrl, fetch }).emails.send(email), { code });
      assert.equal(sent.length, 1);
    });
  }

  it("retries a refused connection", async () => {
    mock.timers.enable({ apis: ["setTimeout"] });
    const { fetch, sent } = fakeFetch(refused, json(202, queued));
    const sending = new Afluem({ apiKey, baseUrl, fetch }).emails.send(email);
    await settle();
    mock.timers.tick(500);
    await sending;
    assert.equal(sent.length, 2);
  });

  it("makes 3 attempts by default and throws the last error", async () => {
    const busy = problem(503, "unavailable", now);
    const { fetch, sent } = fakeFetch(busy, busy, busy, busy);
    await assert.rejects(new Afluem({ apiKey, baseUrl, fetch }).emails.send(email), APIError);
    assert.equal(sent.length, 3);
  });

  it("takes maxRetries from the client and from the call", async () => {
    const busy = problem(503, "unavailable", now);
    const { fetch, sent } = fakeFetch(busy, busy, busy, busy, busy);
    const afluem = new Afluem({ apiKey, baseUrl, fetch, maxRetries: 0 });
    await assert.rejects(afluem.emails.send(email), APIError);
    assert.equal(sent.length, 1);
    await assert.rejects(afluem.emails.send(email, { maxRetries: 3 }), APIError);
    assert.equal(sent.length, 5);
  });

  it("waits Retry-After seconds, up to 60", async () => {
    mock.timers.enable({ apis: ["setTimeout"] });
    const { fetch, sent } = fakeFetch(
      problem(429, "rate_limited", { "Retry-After": "60" }),
      json(202, queued),
    );
    const sending = new Afluem({ apiKey, baseUrl, fetch }).emails.send(email);
    await settle();
    mock.timers.tick(59_999);
    await settle();
    assert.equal(sent.length, 1);
    mock.timers.tick(1);
    await sending;
    assert.equal(sent.length, 2);
  });

  it("throws at once when Retry-After asks for more than 60 seconds", async () => {
    const { fetch, sent } = fakeFetch(
      problem(429, "rate_limited", { "Retry-After": "61" }),
      json(202, queued),
    );
    const error = await new Afluem({ apiKey, baseUrl, fetch }).emails.send(email).catch((e) => e);
    assert.equal(error.retryAfter, 61);
    assert.equal(sent.length, 1);
  });

  it("backs off 0.5 s doubling up to 8 s, less up to 25% jitter", async () => {
    mock.timers.enable({ apis: ["setTimeout"] });
    const busy = problem(502, "upstream_failed");
    const answers: Answer[] = Array.from({ length: 7 }, () => busy);
    const random = mock.method(Math, "random", () => 0);
    const { fetch, sent } = fakeFetch(...answers);
    const sending = new Afluem({ apiKey, baseUrl, fetch, maxRetries: 6 }).emails.send(email);
    const failed = assert.rejects(sending, APIError);
    for (const delay of [500, 1000, 2000, 4000, 8000, 8000]) {
      await settle();
      const before = sent.length;
      mock.timers.tick(delay - 1);
      await settle();
      assert.equal(sent.length, before, `waited less than ${delay} ms`);
      mock.timers.tick(1);
      await settle();
      assert.equal(sent.length, before + 1, `retried after ${delay} ms`);
    }
    await failed;

    random.mock.mockImplementation(() => 0.999_999);
    const shortest = fakeFetch(busy, json(202, queued));
    const retried = new Afluem({ apiKey, baseUrl, fetch: shortest.fetch }).emails.send(email);
    await settle();
    mock.timers.tick(374);
    await settle();
    assert.equal(shortest.sent.length, 1);
    mock.timers.tick(2);
    await retried;
    assert.equal(shortest.sent.length, 2);
  });
});

describe("timeouts and cancellation", () => {
  afterEach(() => {
    mock.timers.reset();
  });

  it("fails an attempt with APITimeoutError after 30 seconds by default", async () => {
    mock.timers.enable({ apis: ["setTimeout"] });
    const { fetch } = fakeFetch(hang);
    const sending = new Afluem({ apiKey, baseUrl, fetch, maxRetries: 0 }).emails.send(email);
    const failed = assert.rejects(sending, (error) => {
      assert.ok(error instanceof APITimeoutError);
      assert.ok(error instanceof APIConnectionError);
      assert.equal(error.name, "APITimeoutError");
      return true;
    });
    await settle();
    mock.timers.tick(30_000);
    await failed;
  });

  it("retries an attempt that timed out, with the per-call timeout", async () => {
    mock.timers.enable({ apis: ["setTimeout"] });
    const { fetch, sent } = fakeFetch(hang, json(202, queued));
    const sending = new Afluem({ apiKey, baseUrl, fetch }).emails.send(email, { timeout: 100 });
    await settle();
    mock.timers.tick(100);
    await settle();
    mock.timers.tick(500);
    await sending;
    assert.equal(sent.length, 2);
  });

  it("stops a retry wait when the caller aborts, throwing the abort reason", async () => {
    mock.timers.enable({ apis: ["setTimeout"] });
    const { fetch, sent } = fakeFetch(
      problem(503, "unavailable", { "Retry-After": "30" }),
      json(202, queued),
    );
    const controller = new AbortController();
    const reason = new Error("shutting down");
    const sending = new Afluem({ apiKey, baseUrl, fetch }).emails.send(email, {
      signal: controller.signal,
    });
    await settle();
    controller.abort(reason);
    await assert.rejects(sending, (error) => error === reason);
    assert.equal(sent.length, 1);
  });

  it("aborts a running attempt when the caller aborts", async () => {
    const { fetch } = fakeFetch(hang);
    const controller = new AbortController();
    const sending = new Afluem({ apiKey, baseUrl, fetch }).emails.send(email, {
      signal: controller.signal,
    });
    await settle();
    controller.abort();
    await assert.rejects(sending, { name: "AbortError" });
  });

  it("sends nothing when the signal is already aborted", async () => {
    const { fetch, sent } = fakeFetch(json(202, queued));
    await assert.rejects(
      new Afluem({ apiKey, baseUrl, fetch }).emails.send(email, { signal: AbortSignal.abort() }),
      { name: "AbortError" },
    );
    assert.equal(sent.length, 0);
  });
});
