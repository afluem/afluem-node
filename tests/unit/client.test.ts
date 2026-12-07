import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { inspect } from "node:util";
import { Afluem, VERSION } from "../../src/index.ts";
import { fakeFetch, json } from "../helpers/fetch.ts";
import { apiKey, baseUrl, email, queued } from "../helpers/fixtures.ts";

describe("new Afluem", () => {
  const saved = { key: process.env.AFLUEM_API_KEY, url: process.env.AFLUEM_BASE_URL };

  afterEach(() => {
    restore("AFLUEM_API_KEY", saved.key);
    restore("AFLUEM_BASE_URL", saved.url);
  });

  it("fails without a base URL, naming the option and the variable", () => {
    delete process.env.AFLUEM_BASE_URL;
    assert.throws(() => new Afluem({ apiKey }), {
      name: "TypeError",
      message: /baseUrl or set AFLUEM_BASE_URL/,
    });
  });

  it("fails without an API key, naming the option and the variable", () => {
    delete process.env.AFLUEM_API_KEY;
    assert.throws(() => new Afluem({ baseUrl }), {
      name: "TypeError",
      message: /apiKey or set AFLUEM_API_KEY/,
    });
  });

  for (const bad of ["mail.example.com", "ftp://mail.example.com", "https://", "https://a b"]) {
    it(`fails on the base URL ${JSON.stringify(bad)}`, () => {
      assert.throws(() => new Afluem({ apiKey, baseUrl: bad }), { name: "TypeError" });
    });
  }

  it("reads AFLUEM_API_KEY and AFLUEM_BASE_URL", async () => {
    process.env.AFLUEM_API_KEY = apiKey;
    process.env.AFLUEM_BASE_URL = baseUrl;
    const { fetch, sent } = fakeFetch(json(202, queued));
    await new Afluem({ fetch }).emails.send(email);
    assert.equal(sent[0]?.url, `${baseUrl}/v1/emails`);
    assert.equal(sent[0]?.headers.get("authorization"), `Bearer ${apiKey}`);
  });

  for (const [given, expected] of [
    [baseUrl, `${baseUrl}/v1/emails`],
    [`${baseUrl}/`, `${baseUrl}/v1/emails`],
    [`${baseUrl}/afluem/`, `${baseUrl}/afluem/v1/emails`],
  ]) {
    it(`joins the path to the base URL ${given}`, async () => {
      const { fetch, sent } = fakeFetch(json(202, queued));
      await new Afluem({ apiKey, baseUrl: given, fetch }).emails.send(email);
      assert.equal(sent[0]?.url, expected);
    });
  }

  it("sends the key only as a bearer token, with JSON and user agent headers", async () => {
    const { fetch, sent } = fakeFetch(json(202, queued));
    await new Afluem({ apiKey, baseUrl, fetch }).emails.send(email);
    const headers = sent[0]?.headers;
    assert.equal(headers?.get("authorization"), `Bearer ${apiKey}`);
    assert.equal(headers?.get("content-type"), "application/json");
    assert.equal(headers?.get("accept"), "application/json");
    assert.equal(
      headers?.get("user-agent"),
      `afluem-node/${VERSION} node/${process.versions.node}`,
    );
    const others = [...(headers?.entries() ?? [])].filter(([name]) => name !== "authorization");
    assert.ok(!JSON.stringify([others, sent[0]?.url, sent[0]?.body]).includes(apiKey));
  });

  it("masks the key in its string, inspect and JSON forms", () => {
    const afluem = new Afluem({ apiKey, baseUrl: `${baseUrl}/` });
    assert.equal(String(afluem), "Afluem(https://mail.example.com, afl_k7m2q9xd_...)");
    for (const form of [
      String(afluem),
      inspect(afluem, { showHidden: true }),
      JSON.stringify(afluem),
    ]) {
      assert.ok(!form.includes("5Jt0bX9q"), form);
    }
    assert.equal(String(new Afluem({ apiKey: "secret", baseUrl })), `Afluem(${baseUrl}, ...)`);
  });
});

function restore(name: string, value: string | undefined): void {
  if (value === undefined) {
    delete process.env[name];
  } else {
    process.env[name] = value;
  }
}
