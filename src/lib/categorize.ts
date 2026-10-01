/**
 * Smart categories. Pure functions, safe on the server and in the browser.
 *
 * Suggestion order: payee default -> keyword rules -> model suggestion -> null.
 */

export type CategorySource = "payee_default" | "keyword_rule" | "model" | null;

export type CategoryOption = { id: string; name: string; is_active: boolean };
export type KeywordRule = { keyword: string; category_id: string };
export type PayeeCategoryInfo = { default_category_id: string | null; is_personal: boolean };

export type CategorySuggestion = { categoryId: string | null; source: CategorySource };

type SuggestInput = {
  payee?: PayeeCategoryInfo | null;
  /** Free text to scan for keywords: the note, the payee name, text read from the screenshot. */
  text?: string | null;
  rules: KeywordRule[];
  /** Category name (or id) proposed by the vision model, if any. */
  modelSuggestion?: string | null;
  categories: CategoryOption[];
};

export function suggestCategory(input: SuggestInput): CategorySuggestion {
  const usable = new Map(input.categories.filter((c) => c.is_active).map((c) => [c.id, c]));

  // 1. Payee default. Personal UPI IDs never auto-apply a default category.
  const defaultId = input.payee?.default_category_id;
  if (defaultId && !input.payee?.is_personal && usable.has(defaultId)) {
    return { categoryId: defaultId, source: "payee_default" };
  }

  // 2. Keyword rules. The longest matching keyword wins, so "diesel pump" beats "pump".
  const haystack = (input.text ?? "").toLowerCase();
  if (haystack) {
    const hit = input.rules
      .filter((r) => r.keyword.trim() && usable.has(r.category_id) && haystack.includes(r.keyword.trim().toLowerCase()))
      .sort((a, b) => b.keyword.length - a.keyword.length)[0];
    if (hit) return { categoryId: hit.category_id, source: "keyword_rule" };
  }

  // 3. Model suggestion, matched by id or by (case-insensitive) name.
  const suggestion = input.modelSuggestion?.trim();
  if (suggestion) {
    const byId = usable.get(suggestion);
    if (byId) return { categoryId: byId.id, source: "model" };
    const byName = [...usable.values()].find((c) => c.name.toLowerCase() === suggestion.toLowerCase());
    if (byName) return { categoryId: byName.id, source: "model" };
  }

  // 4. Nothing found
  return { categoryId: null, source: null };
}

export const CONFIDENCE_THRESHOLD = 0.85;

type ReviewInput = {
  /** Model confidence 0..1. Omit for manual entries. */
  confidence?: number | null;
  amount?: string | number | null;
  paidAt?: string | null;
  categoryId?: string | null;
  /** True when the category was filled in by a suggestion rather than chosen by a person. */
  autoSuggested?: boolean;
};

/** needs_review = confidence < 0.85 OR a required field is missing OR category is null (OR it was auto-filled). */
export function needsReview(input: ReviewInput): boolean {
  if (input.confidence !== undefined && input.confidence !== null && input.confidence < CONFIDENCE_THRESHOLD) {
    return true;
  }
  if (!input.amount || !input.paidAt) return true;
  if (!input.categoryId) return true;
  return Boolean(input.autoSuggested);
}
