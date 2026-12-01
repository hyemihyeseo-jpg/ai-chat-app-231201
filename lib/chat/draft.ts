export type DraftIntent = { kind: "empty" } | { kind: "hint" } | { kind: "message"; content: string };

export function messageFromDraft(draft: string): DraftIntent {
  const trimmed = draft.trim();
  if (!trimmed) return { kind: "empty" };
  if (!trimmed.startsWith("/")) return { kind: "message", content: trimmed };

  const content = trimmed.slice(1).trim();
  if (!content) return { kind: "hint" };
  return { kind: "message", content };
}

export function showsPromptHint(draft: string): boolean {
  return draft.trimStart().startsWith("/");
}
