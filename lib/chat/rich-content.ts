import { hideOpenFence, isCardTitle, parseCardBlock, type CardItem } from "@/lib/chat/cards";

export type InlineNode =
  | { type: "text"; value: string }
  | { type: "strong"; value: string }
  | { type: "em"; value: string }
  | { type: "code"; value: string }
  | { type: "link"; text: string; href: string };

export type RichImage = { alt: string; src: string };

export type PlaceItem = {
  title: InlineNode[];
  body: InlineNode[];
  image?: RichImage;
  extraImages: RichImage[];
  href?: string;
};

export type ListEntry = {
  inlines: InlineNode[];
  images: RichImage[];
};

export type RichBlock =
  | { type: "heading"; level: 2 | 3; inlines: InlineNode[] }
  | { type: "paragraph"; inlines: InlineNode[] }
  | { type: "list"; ordered: boolean; items: ListEntry[] }
  | { type: "quote"; inlines: InlineNode[] }
  | { type: "code"; value: string }
  | { type: "gallery"; images: RichImage[] }
  | { type: "places"; items: PlaceItem[] }
  | { type: "cards"; items: CardItem[] };

const URL_MAX = 2_000;
const BLURB_MAX = 220;

export function parseRichContent(source: string): RichBlock[] {
  return compose(parseRaw(hideIncompleteTail(hideOpenFence(source))));
}

export function inlinePlain(nodes: InlineNode[]): string {
  return nodes.map((node) => (node.type === "link" ? node.text : node.value)).join("");
}

type RawBlock =
  | { type: "heading"; level: 2 | 3; inlines: InlineNode[] }
  | { type: "paragraph"; inlines: InlineNode[]; images: RichImage[] }
  | { type: "list"; ordered: boolean; items: ListEntry[] }
  | { type: "quote"; inlines: InlineNode[] }
  | { type: "code"; value: string }
  | { type: "image"; image: RichImage }
  | { type: "cards"; items: CardItem[] };

function parseRaw(source: string): RawBlock[] {
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  const blocks: RawBlock[] = [];
  const paragraph: string[] = [];
  let index = 0;

  const flushParagraph = () => {
    if (paragraph.length === 0) return;
    const text = paragraph.join("\n").trim();
    paragraph.length = 0;
    if (!text) return;
    pushParagraph(blocks, text);
  };

  while (index < lines.length) {
    const line = lines[index] ?? "";
    if (line.startsWith("```")) {
      flushParagraph();
      const lang = (line.trim().slice(3).trim().split(/\s+/)[0] ?? "").toLowerCase();
      const code: string[] = [];
      index += 1;
      while (index < lines.length && !(lines[index] ?? "").startsWith("```")) {
        code.push(lines[index] ?? "");
        index += 1;
      }
      if (index < lines.length) index += 1;
      const value = code.join("\n");
      const cards = lang === "cards" ? parseCardBlock(value) : [];
      if (cards.length > 0) blocks.push({ type: "cards", items: cards });
      else if (lang !== "cards") blocks.push({ type: "code", value });
      continue;
    }

    if (line.trim() === "" || /^(-{3,}|\*{3,}|_{3,})$/.test(line.trim())) {
      flushParagraph();
      index += 1;
      continue;
    }

    const heading = /^(#{1,3})\s+(.+)$/.exec(line.trim());
    if (heading) {
      flushParagraph();
      const marks = heading[1] ?? "##";
      blocks.push({
        type: "heading",
        level: marks.length >= 3 ? 3 : 2,
        inlines: parseInlines(heading[2] ?? "").inlines,
      });
      index += 1;
      continue;
    }

    if (line.startsWith(">")) {
      flushParagraph();
      const parts: string[] = [];
      while (index < lines.length && (lines[index] ?? "").startsWith(">")) {
        parts.push((lines[index] ?? "").replace(/^>\s?/, ""));
        index += 1;
      }
      blocks.push({ type: "quote", inlines: parseInlines(parts.join(" ")).inlines });
      continue;
    }

    const listMatch = /^(\s*)([-*+]|\d+[.)])\s+(.+)$/.exec(line);
    if (listMatch) {
      flushParagraph();
      const ordered = /\d/.test(listMatch[2] ?? "");
      const items: ListEntry[] = [];
      while (index < lines.length) {
        const current = lines[index] ?? "";
        const item = /^(\s*)([-*+]|\d+[.)])\s+(.+)$/.exec(current);
        if (!item || /\d/.test(item[2] ?? "") !== ordered) break;
        const parsed = parseInlines(item[3] ?? "");
        items.push({ inlines: parsed.inlines, images: parsed.images });
        index += 1;
        while (index < lines.length && isImageLine(lines[index] ?? "")) {
          const image = parseInlines((lines[index] ?? "").trim()).images[0];
          const last = items[items.length - 1];
          if (image && last) last.images.push(image);
          index += 1;
        }
      }
      if (items.length > 0) blocks.push({ type: "list", ordered, items });
      continue;
    }

    paragraph.push(line.trim());
    index += 1;
  }

  flushParagraph();
  return blocks;
}

function pushParagraph(blocks: RawBlock[], text: string) {
  const parsed = parseInlines(text.replace(/\n+/g, " "));
  const inlines = trimInlines(parsed.inlines);
  if (inlines.length === 0) {
    for (const image of parsed.images) blocks.push({ type: "image", image });
    return;
  }
  blocks.push({ type: "paragraph", inlines, images: parsed.images });
}

function isImageLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.startsWith("![")) return false;
  const parsed = parseInlines(trimmed);
  return parsed.inlines.length === 0 && parsed.images.length > 0;
}

function parseInlines(input: string): { inlines: InlineNode[]; images: RichImage[] } {
  const inlines: InlineNode[] = [];
  const images: RichImage[] = [];
  let text = "";
  let index = 0;

  const flush = () => {
    if (!text) return;
    inlines.push({ type: "text", value: text });
    text = "";
  };

  while (index < input.length) {
    const image = input.startsWith("![", index) ? readImage(input, index) : null;
    if (image) {
      flush();
      images.push(image.image);
      index = image.next;
      continue;
    }

    const link = input[index] === "[" ? readLink(input, index) : null;
    if (link) {
      flush();
      inlines.push(link.node);
      index = link.next;
      continue;
    }

    if (input.startsWith("**", index) || input.startsWith("__", index)) {
      const marker = input.slice(index, index + 2);
      const end = input.indexOf(marker, index + 2);
      if (end > index + 2) {
        flush();
        inlines.push({ type: "strong", value: input.slice(index + 2, end) });
        index = end + 2;
        continue;
      }
      index += 2;
      continue;
    }

    const marker = input[index];
    if ((marker === "*" || marker === "_") && input[index + 1] !== marker) {
      const end = input.indexOf(marker, index + 1);
      if (end > index + 1) {
        flush();
        inlines.push({ type: "em", value: input.slice(index + 1, end) });
        index = end + 1;
        continue;
      }
      index += 1;
      continue;
    }

    if (marker === "`") {
      const end = input.indexOf("`", index + 1);
      if (end > index) {
        flush();
        inlines.push({ type: "code", value: input.slice(index + 1, end) });
        index = end + 1;
        continue;
      }
      index += 1;
      continue;
    }

    if (input.startsWith("http://", index) || input.startsWith("https://", index)) {
      const matched = /^https?:\/\/[^\s<]+/.exec(input.slice(index));
      const raw = matched?.[0]?.replace(/[),.;]+$/, "");
      const href = raw ? safeHttpUrl(raw) : null;
      if (raw && href) {
        flush();
        inlines.push({ type: "link", text: raw, href });
        index += raw.length;
        continue;
      }
    }

    text += input[index] ?? "";
    index += 1;
  }

  flush();
  return { inlines: compactText(inlines), images };
}

function readImage(input: string, start: number): { image: RichImage; next: number } | null {
  const altEnd = input.indexOf("]", start + 2);
  if (altEnd < 0 || input[altEnd + 1] !== "(") return null;
  const urlEnd = input.indexOf(")", altEnd + 2);
  if (urlEnd < 0) return null;
  const src = safeHttpUrl(input.slice(altEnd + 2, urlEnd).trim());
  if (!src) return null;
  const alt = input.slice(start + 2, altEnd).trim();
  return { image: { alt, src }, next: urlEnd + 1 };
}

function readLink(input: string, start: number): { node: InlineNode; next: number } | null {
  const labelEnd = input.indexOf("]", start + 1);
  if (labelEnd < 0 || input[labelEnd + 1] !== "(") return null;
  const urlEnd = input.indexOf(")", labelEnd + 2);
  if (urlEnd < 0) return null;
  const href = safeHttpUrl(input.slice(labelEnd + 2, urlEnd).trim());
  const text = input.slice(start + 1, labelEnd).trim();
  if (!href || !text) return null;
  return { node: { type: "link", text, href }, next: urlEnd + 1 };
}

function safeHttpUrl(value: string): string | null {
  if (!value || value.length > URL_MAX) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (url.username || url.password) return null;
    return url.href;
  } catch {
    return null;
  }
}

function hideIncompleteTail(source: string): string {
  const imageAt = source.lastIndexOf("![");
  if (imageAt >= 0 && !source.slice(imageAt).includes("\n") && !readImage(source, imageAt)) {
    return source.slice(0, imageAt);
  }
  const linkAt = source.lastIndexOf("](");
  if (linkAt >= 0 && !source.slice(linkAt).includes(")") && !source.slice(linkAt).includes("\n")) {
    const open = source.lastIndexOf("[", linkAt);
    if (open >= 0) return source.slice(0, open);
  }
  return source;
}

function compose(raw: RawBlock[]): RichBlock[] {
  const blocks: RichBlock[] = [];
  let index = 0;
  while (index < raw.length) {
    const places = consumePlaces(raw, index);
    if (places) {
      if (places.items.some((item) => !item.image)) blocks.push({ type: "cards", items: places.items.map(placeToCard) });
      else blocks.push({ type: "places", items: places.items });
      index = places.next;
      continue;
    }

    const block = raw[index];
    if (!block) break;
    if (block.type === "cards") {
      blocks.push(block);
      index += 1;
      continue;
    }
    if (block.type === "image") {
      const images: RichImage[] = [];
      while (raw[index]?.type === "image") {
        const image = raw[index];
        if (image?.type === "image") images.push(image.image);
        index += 1;
      }
      blocks.push({ type: "gallery", images });
      continue;
    }
    if (block.type === "paragraph") {
      if (block.inlines.length > 0) blocks.push({ type: "paragraph", inlines: block.inlines });
      if (block.images.length > 0) blocks.push({ type: "gallery", images: block.images });
      index += 1;
      continue;
    }
    if (block.type === "list" && block.items.some((item) => item.images.length > 0)) {
      blocks.push({ type: "places", items: block.items.map(entryToPlace) });
      index += 1;
      continue;
    }
    if (block.type === "list") {
      blocks.push({ type: "list", ordered: block.ordered, items: block.items });
      index += 1;
      continue;
    }
    blocks.push(block);
    index += 1;
  }
  return blocks;
}

function consumePlaces(raw: RawBlock[], start: number): { items: PlaceItem[]; next: number } | null {
  const first = takePlace(raw, start);
  if (!first) return null;
  const items = [first.item];
  let next = first.next;
  while (next < raw.length) {
    const again = takePlace(raw, next);
    if (!again) break;
    items.push(again.item);
    next = again.next;
  }
  if (items.some((item) => !item.image) && items.length < 2) return null;
  return { items, next };
}

function placeToCard(item: PlaceItem): CardItem {
  const title = inlinePlain(item.title).trim();
  return { title, text: inlinePlain(item.body).trim().slice(0, 160), query: title, src: item.image?.src };
}

function takePlace(raw: RawBlock[], index: number): { item: PlaceItem; next: number } | null {
  const block = raw[index];
  if (!block) return null;

  let title: InlineNode[] | null = null;
  const body: InlineNode[] = [];
  const images: RichImage[] = [];

  if (block.type === "heading") {
    title = block.inlines;
  } else if (block.type === "paragraph" && isShortTitle(block.inlines)) {
    const split = splitTitle(block.inlines);
    title = split.title;
    body.push(...split.body);
    images.push(...block.images);
  } else {
    return null;
  }

  let cursor = index + 1;
  let hasBody = body.length > 0;
  while (cursor < raw.length && cursor < index + 5) {
    const next = raw[cursor];
    if (!next) break;
    if (next.type === "heading" || (next.type === "paragraph" && isShortTitle(next.inlines))) break;
    if (next.type === "list" || next.type === "code" || next.type === "quote") break;
    if (next.type === "image") {
      const previous = raw[cursor - 1];
      if (hasBody && images.length > 0 && previous?.type !== "image") break;
      images.push(next.image);
      cursor += 1;
      continue;
    }
    if (next.type === "paragraph") {
      if (hasBody) break;
      const plain = inlinePlain(next.inlines).trim();
      if (plain.length > BLURB_MAX) break;
      appendInlines(body, next.inlines);
      if (images.length === 0) images.push(...next.images);
      hasBody = true;
      cursor += 1;
      continue;
    }
    break;
  }

  const image = images[0];
  const description = trimInlines(body);
  if (!title || title.length === 0) return null;
  if (!image && (description.length === 0 || !isCardTitle(inlinePlain(title)))) return null;
  return {
    item: {
      title,
      body: description,
      image,
      extraImages: images.slice(1),
      href: firstHref(title) ?? firstHref(description),
    },
    next: cursor,
  };
}

function entryToPlace(item: ListEntry): PlaceItem {
  const split = splitTitle(item.inlines);
  return {
    title: split.title.length > 0 ? split.title : [{ type: "text", value: "장소" }],
    body: split.body,
    image: item.images[0],
    extraImages: item.images.slice(1),
    href: firstHref(item.inlines),
  };
}

function isShortTitle(nodes: InlineNode[]): boolean {
  const text = inlinePlain(nodes).trim();
  if (!text || text.length > 60) return false;
  return nodes[0]?.type === "strong";
}

function splitTitle(nodes: InlineNode[]): { title: InlineNode[]; body: InlineNode[] } {
  if (nodes[0]?.type !== "strong") return { title: nodes, body: [] };
  return { title: [nodes[0]], body: stripLeadingSeparator(nodes.slice(1)) };
}

function stripLeadingSeparator(nodes: InlineNode[]): InlineNode[] {
  const [first, ...rest] = trimInlines(nodes);
  if (!first) return [];
  if (first.type !== "text") return [first, ...rest];
  const value = first.value.replace(/^[\s:—–\-|]+/, "");
  if (!value) return rest;
  return [{ ...first, value }, ...rest];
}

function appendInlines(target: InlineNode[], nodes: InlineNode[]) {
  const trimmed = trimInlines(nodes);
  if (trimmed.length === 0) return;
  if (target.length > 0) target.push({ type: "text", value: " " });
  target.push(...trimmed);
}

function firstHref(nodes: InlineNode[]): string | undefined {
  const link = nodes.find((node) => node.type === "link");
  return link?.type === "link" ? link.href : undefined;
}

function compactText(nodes: InlineNode[]): InlineNode[] {
  const merged: InlineNode[] = [];
  for (const node of nodes) {
    if (node.type === "text") {
      const value = node.value.replace(/[ \t]{2,}/g, " ");
      if (!value) continue;
      const previous = merged[merged.length - 1];
      if (previous?.type === "text") previous.value += value;
      else merged.push({ type: "text", value });
      continue;
    }
    merged.push(node);
  }
  return merged;
}

function trimInlines(nodes: InlineNode[]): InlineNode[] {
  const copy = nodes.map((node) => ({ ...node }));
  const first = copy[0];
  const last = copy[copy.length - 1];
  if (first?.type === "text") first.value = first.value.trimStart();
  if (last?.type === "text") last.value = last.value.trimEnd();
  return copy.filter((node) => node.type !== "text" || node.value.length > 0);
}
