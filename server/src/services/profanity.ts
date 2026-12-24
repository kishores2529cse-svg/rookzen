import leoProfanity from 'leo-profanity';

// Load default English dictionary once
leoProfanity.loadDictionary('en');
leoProfanity.add(['damn', 'dammit', 'hell', 'stfu', 'wtf']);

export interface FilteredTextResult {
  text: string;
  flagged: boolean;
}

export function filterProfanity(raw: string): FilteredTextResult {
  const trimmed = raw.trim().slice(0, 300);
  if (!trimmed) {
    return { text: '', flagged: false };
  }
  const flagged = leoProfanity.check(trimmed.toLowerCase());
  const text = flagged ? leoProfanity.clean(trimmed, '*') : trimmed;
  return { text, flagged };
}
