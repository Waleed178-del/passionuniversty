/**
 * Makes free-text safe to embed inside a quoted PostgREST `.or()` filter value.
 * Strips characters that end a quoted value or change filter grammar
 * (quotes, backslashes, commas, parentheses) and ilike wildcards.
 */
export function pgrstSafeTerm(input: string): string {
  return input
    .replace(/["\\,()%*_:]/g, " ")
    .trim()
    .slice(0, 100);
}
