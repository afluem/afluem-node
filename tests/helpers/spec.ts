import { readFileSync } from "node:fs";
import { parse } from "yaml";

export interface Schema {
  type?: string;
  required?: string[];
  properties?: Record<string, Schema & { examples?: unknown[] }>;
  items?: Schema;
  $ref?: string;
  enum?: string[];
}

interface OperationObject {
  operationId?: string;
  security?: Record<string, string[]>[];
}

interface Document {
  security?: Record<string, string[]>[];
  paths: Record<string, Record<string, OperationObject>>;
  components: { schemas: Record<string, Schema> };
}

export const spec = parse(
  readFileSync(new URL("../../openapi/openapi.yaml", import.meta.url), "utf8"),
) as Document;

const methods = new Set(["get", "post", "put", "patch", "delete"]);

export function apiKeyOperations(): { operationId: string; method: string; path: string }[] {
  const out = [];
  for (const [path, item] of Object.entries(spec.paths)) {
    for (const [method, operation] of Object.entries(item)) {
      if (!methods.has(method)) {
        continue;
      }
      const security = operation.security ?? spec.security ?? [];
      if (security.some((requirement) => "apiKey" in requirement)) {
        out.push({ operationId: operation.operationId ?? "", method: method.toUpperCase(), path });
      }
    }
  }
  return out;
}

export function schema(name: string): Schema {
  const found = spec.components.schemas[name];
  if (!found) {
    throw new Error(`no schema ${name} in openapi/openapi.yaml`);
  }
  return found;
}

export function example<T>(schemaName: string, property: string): T {
  const value = schema(schemaName).properties?.[property]?.examples?.[0];
  if (value === undefined) {
    throw new Error(`no example for ${schemaName}.${property} in openapi/openapi.yaml`);
  }
  return value as T;
}

export function checkAgainst(schemaName: string, body: Record<string, unknown>): string[] {
  const s = schema(schemaName);
  const problems: string[] = [];
  for (const key of Object.keys(body)) {
    if (!s.properties?.[key]) {
      problems.push(`${schemaName} has no property ${key}`);
    }
  }
  for (const key of s.required ?? []) {
    if (!(key in body)) {
      problems.push(`${schemaName} requires ${key}`);
    }
  }
  return problems;
}
