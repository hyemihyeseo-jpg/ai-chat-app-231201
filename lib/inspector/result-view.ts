export type ResultImage = {
  mimeType: string;
  src: string;
};

const RESULT_LIMIT = 100_000;
const BLOB_PREVIEW = 64;
const MAX_IMAGES = 4;
const MAX_IMAGE_CHARS = 1_500_000;
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/gif", "image/webp"] as const;

type ImageMime = (typeof IMAGE_TYPES)[number];

export function presentResult(value: unknown): { body: string; images: ResultImage[] } {
  const images: ResultImage[] = [];
  try {
    const text = JSON.stringify(redact(value, 0, images), null, 2) ?? "null";
    return { body: text.length > RESULT_LIMIT ? `${text.slice(0, RESULT_LIMIT)}\n…` : text, images };
  } catch {
    return { body: "결과를 표시할 수 없습니다.", images: [] };
  }
}

export function isRenderableImage(image: ResultImage): boolean {
  return IMAGE_TYPES.some((mime) => image.mimeType === mime && image.src.startsWith(`data:${mime};base64,`));
}

function redact(value: unknown, depth: number, images: ResultImage[]): unknown {
  if (depth > 8) return value;
  if (Array.isArray(value)) return value.map((item) => redact(item, depth + 1, images));
  if (typeof value !== "object" || value === null) return value;

  const record = value as Record<string, unknown>;
  const image = takeImage(record, images);
  if (image) return image;

  const next: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(record)) {
    if (key === "blob" && typeof item === "string") {
      const cleaned = item.replace(/\s/g, "");
      next.blobBytes = Math.floor((cleaned.replace(/=+$/, "").length * 3) / 4);
      next.mimeType = typeof record.mimeType === "string" ? record.mimeType : undefined;
      next.blob = item.length > BLOB_PREVIEW ? `${item.slice(0, BLOB_PREVIEW)}…` : item;
      continue;
    }
    next[key] = redact(item, depth + 1, images);
  }
  return next;
}

function takeImage(record: Record<string, unknown>, images: ResultImage[]): Record<string, unknown> | null {
  if (record.type !== "image" || typeof record.data !== "string") return null;
  const mime = imageMime(record.mimeType);
  const data = record.data.replace(/\s/g, "");
  if (!mime || !isBase64(data) || images.length >= MAX_IMAGES) {
    return { ...record, data: "이미지를 표시할 수 없습니다." };
  }
  images.push({ mimeType: mime, src: `data:${mime};base64,${data}` });
  return { ...record, data: `이미지 ${images.length}` };
}

function imageMime(value: unknown): ImageMime | null {
  if (typeof value !== "string") return null;
  const mime = value.split(";", 1)[0]?.trim().toLowerCase();
  return IMAGE_TYPES.find((item) => item === mime) ?? null;
}

function isBase64(value: string): boolean {
  if (value.length === 0 || value.length > MAX_IMAGE_CHARS || value.length % 4 !== 0) return false;
  return /^[A-Za-z0-9+/]+={0,2}$/.test(value);
}
