import { linkupFetch, linkupSearch, type LinkupFetchResponse, type LinkupSearchResponse } from "@/lib/linkup";
import { tavilyExtract, tavilySearch } from "@/lib/tavily";

type SearchParams = {
  query: string;
  depth: "fast" | "standard" | "deep";
  maxResults?: number;
  includeDomains?: string[];
  excludeDomains?: string[];
};

/**
 * Provider-agnostic search wrapper.
 *
 * Reads SEARCH_PROVIDER env var to choose between "linkup" (default) and "tavily".
 */
export async function search(params: SearchParams): Promise<LinkupSearchResponse> {
  const provider = (process.env.SEARCH_PROVIDER ?? "linkup").toLowerCase();

  if (provider === "tavily") {
    return tavilySearch(params);
  }

  return linkupSearch(params);
}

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
