import { demoLinkupSearch } from "@/lib/demo/demo_backend";
import { isDemoMode } from "@/lib/demo/demo_backend";
import type { LinkupSearchResponse } from "@/lib/linkup";
import { tavily } from "@tavily/core";

/**
 * Tavily search adapter that returns results in the same
 * { results: { name, url, content }[] } shape as LinkupSearchResponse.
 */
export async function tavilySearch(params: {
  query: string;
  depth: "fast" | "standard" | "deep";
  maxResults?: number;
  includeDomains?: string[];
  excludeDomains?: string[];
}): Promise<LinkupSearchResponse> {
  if (isDemoMode()) {
    return demoLinkupSearch(params.query);
  }

  const apiKey = process.env.TAVILY_API_KEY;
  if (!apiKey) throw new Error("TAVILY_API_KEY is not set.");

  const client = tavily({ apiKey });

  // Map Linkup depth to Tavily search_depth
  const searchDepth: "basic" | "advanced" =
    params.depth === "fast" ? "basic" : "advanced";

  const response = await client.search(params.query, {
    searchDepth,
    maxResults: params.maxResults ?? 10,
    includeDomains: params.includeDomains,
    excludeDomains: params.excludeDomains,
  });

  return {
    results: response.results.map((r) => ({
      name: r.title,
      url: r.url,
      content: r.content,
    })),
  };
}
