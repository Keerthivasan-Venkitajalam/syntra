import { linkupFetch, type LinkupFetchResponse } from "@/lib/linkup";
import { tavilyExtract } from "@/lib/tavily";

// ─────────────────────────────────────────────────────────────────
// Provider-agnostic fetch wrapper
//
// Routes to linkupFetch or tavilyExtract based on SEARCH_PROVIDER.
// Default: "linkup" (preserves existing behaviour).
// ─────────────────────────────────────────────────────────────────

type SearchProvider = "linkup" | "tavily";

function getProvider(): SearchProvider {
  const env = process.env.SEARCH_PROVIDER?.toLowerCase();
  if (env === "tavily") return "tavily";
  return "linkup";
}

/**
 * Fetch a URL and return LLM-ready markdown.
 * Delegates to Linkup /fetch or Tavily Extract based on SEARCH_PROVIDER.
 */
export async function fetchUrl(url: string): Promise<LinkupFetchResponse> {
  const provider = getProvider();
  if (provider === "tavily") {
    return tavilyExtract(url);
  }
  return linkupFetch(url);
}
