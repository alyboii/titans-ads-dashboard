/** The language model that writes the summary. */
export type Writer = "Claude" | "Gemini";

/** Written by a language model, checked by the server. */
export type Summary = {
  headline: string;
  text: string;
  /** What to look at next in Ads Manager. */
  checks: string[];
};
