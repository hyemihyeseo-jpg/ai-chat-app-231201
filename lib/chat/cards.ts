export type CardItem = {
  title: string;
  text: string;
  query: string;
  src?: string;
};

const MAX_CARDS = 6;
const GENERIC_TITLES = new Set([
  "요약",
  "정리",
  "결론",
  "주의",
  "참고",
  "개요",
  "소개",
  "방법",
  "팁",
  "준비",
  "준비물",
  "일정",
  "코스",
  "추천",
  "오전",
  "오후",
  "저녁",
  "아침",
]);

export function parseCardBlock(source: string): CardItem[] {
  const items: CardItem[] = [];
  for (const line of source.split("\n")) {
    const trimmed = line.trim().replace(/^[-*]\s+/, "");
    if (!trimmed) continue;
    const parts = trimmed.split("|").map((part) => part.trim().replace(/\s+/g, " "));
    const title = stripQuotes(parts[0] ?? "");
    const text = stripQuotes(parts[1] ?? "").slice(0, 160);
    const query = stripQuotes(parts[2] ?? "") || title;
    if (!isCardTitle(title) || query.length === 0 || query.length > 120) continue;
    items.push({ title, text, query });
    if (items.length >= MAX_CARDS) break;
  }
  return items;
}

export function isCardTitle(value: string): boolean {
  const title = value.trim();
  if (title.length < 2 || title.length > 40) return false;
  if (/[.!?。？]/.test(title)) return false;
  if (/^\d/.test(title)) return false;
  if (GENERIC_TITLES.has(title)) return false;
  return true;
}

export function hideOpenFence(source: string): string {
  const parts = source.split("```");
  if (parts.length % 2 === 1) return source;
  parts.pop();
  return parts.join("```");
}

function stripQuotes(value: string): string {
  return value.replace(/^["'`]+|["'`]+$/g, "").trim();
}
