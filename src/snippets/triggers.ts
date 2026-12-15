import { Snippet } from "./types";

/**
 * Pick a trigger that is not already used by another shortcut. The suggested
 * trigger for a section is "sec", which the starter library also uses; without
 * this the built-in shortcut would win and the new one would appear to do
 * nothing.
 */
export function ensureUniqueTriggers(snippets: Snippet[], existing: Snippet[] = []): Snippet[] {
  const used = [...existing];
  return snippets.map((snippet) => {
    const trigger = uniqueTrigger(snippet.trigger, used);
    const next = trigger === snippet.trigger ? snippet : { ...snippet, trigger };
    used.push(next);
    return next;
  });
}

export function uniqueTrigger(base: string, snippets: Snippet[], exceptId?: string): string {
  const trimmed = base.trim();
  if (!trimmed) return trimmed;

  const used = new Set(snippets.filter((snippet) => snippet.id !== exceptId).map((snippet) => snippet.trigger));
  if (!used.has(trimmed)) return trimmed;

  let counter = 2;
  while (used.has(`${trimmed}${counter}`)) counter += 1;
  return `${trimmed}${counter}`;
}
