/** Naive English plural for the business's own word for "site" (Site -> Sites, Branch -> Branches, Agency -> Agencies). */
export function pluralize(word: string): string {
  const w = word.trim();
  if (!w) return "Projects";
  if (/[^aeiou]y$/i.test(w)) return `${w.slice(0, -1)}ies`;
  if (/(s|x|z|ch|sh)$/i.test(w)) return `${w}es`;
  return `${w}s`;
}
