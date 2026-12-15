import { linkupSearch, type LinkupSearchResponse } from "@/lib/linkup";
import { tavilySearch } from "@/lib/tavily";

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
