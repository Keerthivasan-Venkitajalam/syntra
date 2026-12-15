import { demoLinkupSearch } from "@/lib/demo/demo_backend";
import { isDemoMode } from "@/lib/demo/demo_backend";
import type { LinkupFetchResponse, LinkupSearchResponse } from "@/lib/linkup";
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

// ─────────────────────────────────────────────────────────────────
// Tavily Extract — converts a URL (HTML or PDF) to LLM-ready markdown
//
// Uses the Tavily Extract REST API directly (no SDK dependency needed
// at runtime — keeps parity with the Linkup fetch-with-retry pattern).
// ─────────────────────────────────────────────────────────────────

const TAVILY_EXTRACT_URL = "https://api.tavily.com/extract";

export async function tavilyExtract(url: string): Promise<LinkupFetchResponse> {
  const isPdf = /\.pdf(\?|$)/i.test(url);

  if (isDemoMode()) {
    return { content: "", title: undefined, url, isPdf };
  }

  const apiKey = process.env.TAVILY_API_KEY;
  if (!apiKey) throw new Error("TAVILY_API_KEY is not set.");

  const response = await fetch(TAVILY_EXTRACT_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      api_key: apiKey,
      urls: [url],
      format: "markdown",
    }),
  });

  if (!response.ok) {
    const msg = await response.text();
    throw new Error(`Tavily /extract error ${response.status}: ${msg}`);
  }

  const data = (await response.json()) as {
    results?: Array<{ url: string; raw_content?: string; title?: string }>;
  };

  const result = data.results?.[0];
  return {
    content: result?.raw_content ?? "",
    title: result?.title,
    url,
    isPdf,
  };
}
