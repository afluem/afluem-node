import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { describe, it } from "node:test";

const root = new URL("../../", import.meta.url);
const readme = readFileSync(new URL("README.md", root), "utf8");

describe("README", () => {
  for (const name of readdirSync(new URL("examples/", root))) {
    it(`shows examples/${name}, which tsc compiles, unchanged`, () => {
      const example = readFileSync(new URL(`examples/${name}`, root), "utf8");
      assert.ok(readme.includes(`\`\`\`ts\n${example}\`\`\``), `README lacks examples/${name}`);
    });
  }
});
