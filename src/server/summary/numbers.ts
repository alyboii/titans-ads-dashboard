/**
 * The figures in a text, so "€1,234.50" and "41%" become "1234.50" and "41%".
 * The unit stays, because 41 conversions and 41% are different claims.
 */
function figures(text: string): string[] {
  return [...text.matchAll(/\d[\d,]*(?:\.\d+)?(?:%|[KM]\b)?/g)].map(([figure]) => figure.replaceAll(",", ""));
}

/**
 * Figures in the model's text that are not in the facts it was given. A language
 * model can write a wrong number that looks right, so this is checked by code.
 */
export function inventedFigures(text: string, facts: string): string[] {
  const exact = figures(facts);
  // "41%" is a fair way to say 40.7%, and the points next to the summary do so too.
  const rounded = exact.filter((figure) => figure.endsWith("%")).map((figure) => `${Math.round(parseFloat(figure))}%`);
  const known = new Set([...exact, ...rounded]);
  return figures(text).filter((figure) => !known.has(figure));
}
