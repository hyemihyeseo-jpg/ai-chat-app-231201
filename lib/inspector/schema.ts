function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function exampleArgs(schema: unknown): string {
  if (!isRecord(schema) || !isRecord(schema.properties)) return "{}";
  const required = new Set(Array.isArray(schema.required) ? schema.required.filter((item) => typeof item === "string") : []);
  const entries = Object.entries(schema.properties);
  const source = required.size > 0 ? entries.filter(([key]) => required.has(key)) : entries;
  const body: Record<string, unknown> = {};
  for (const [key, property] of source) {
    body[key] = exampleValue(property);
  }
  return JSON.stringify(body, null, 2);
}

function exampleValue(property: unknown): unknown {
  if (!isRecord(property)) return "";
  if (Array.isArray(property.enum) && property.enum.length > 0) return property.enum[0];
  if (property.type === "number" || property.type === "integer") return 0;
  if (property.type === "boolean") return false;
  if (property.type === "array") return [];
  if (property.type === "object") return {};
  return "";
}
