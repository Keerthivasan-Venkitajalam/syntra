import { tavily } from "@tavily/core";
import { runGatewayJson } from "@/lib/aiGateway";
import {
  linkupFetch,
  linkupResearch,
  linkupSearch,
  type LinkupFetchResponse,
  type LinkupResearchResponse,
  type LinkupSearchResponse,
} from "@/lib/linkup";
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

// ─────────────────────────────────────────────────────────────────
// Provider detection
// ─────────────────────────────────────────────────────────────────
function getSearchProvider(): "linkup" | "tavily" {
  const provider = process.env.SEARCH_PROVIDER?.toLowerCase();
  if (provider === "tavily") return "tavily";
  return "linkup"; // default
}

// ─────────────────────────────────────────────────────────────────
// Tavily search helper (internal)
// ─────────────────────────────────────────────────────────────────
async function tavilyRawSearch(query: string, maxResults = 5) {
  const apiKey = process.env.TAVILY_API_KEY;
  if (!apiKey) throw new Error("TAVILY_API_KEY is not set.");

  const client = tavily({ apiKey });
  const response = await client.search(query, {
    searchDepth: "advanced",
    maxResults,
    includeAnswer: false,
  });

  return response;
}

// ─────────────────────────────────────────────────────────────────
// research() — unified research abstraction
//
// When SEARCH_PROVIDER=linkup  → delegates to linkupResearch
// When SEARCH_PROVIDER=tavily  → fans out 2–3 tavilySearch calls
//   and synthesises results via the AI gateway into the same
//   LinkupResearchResponse shape ({ answer, sources }).
// ─────────────────────────────────────────────────────────────────
export async function research(params: {
  query: string;
  mode: "answer" | "investigate" | "research";
  depth?: "S" | "M" | "L" | "XL";
}): Promise<LinkupResearchResponse> {
  const provider = getSearchProvider();

  if (provider === "linkup") {
    return linkupResearch(params);
  }

  // ── Tavily fallback: fan-out search + LLM synthesis ──

  // Generate 2–3 complementary queries to cover the research space
  const queries = buildFanOutQueries(params.query, params.mode);

  // Execute searches in parallel
  const searchResults = await Promise.all(
    queries.map((q) => tavilyRawSearch(q, 5))
  );

  // Deduplicate and aggregate results
  const seenUrls = new Set<string>();
  const allResults: Array<{ title: string; url: string; content: string }> = [];

  for (const response of searchResults) {
    for (const result of response.results) {
      if (!seenUrls.has(result.url)) {
        seenUrls.add(result.url);
        allResults.push({
          title: result.title,
          url: result.url,
          content: result.content,
        });
      }
    }
  }

  // Build context for LLM synthesis
  const context = allResults
    .map((r, i) => `[${i + 1}] ${r.title}\nURL: ${r.url}\n${r.content}`)
    .join("\n\n")
    .slice(0, 8000);

  const synthesised = await runGatewayJson<{ answer: string }>({
    system:
      "You are a deep research analyst. Synthesise the provided search results into a comprehensive, evidence-based answer. Cite specific facts and data points. Be thorough but concise.",
    prompt: `Research query: ${params.query}\n\nSearch results:\n${context}\n\nProvide a comprehensive synthesised answer covering all key findings.`,
    schemaHint: '{"answer":"string (comprehensive synthesis of all findings)"}',
  });

  return {
    answer: synthesised?.answer ?? allResults.map((r) => r.content).join("\n\n").slice(0, 4000),
    sources: allResults.map((r) => ({ name: r.title, url: r.url })),
  };
}

// ─────────────────────────────────────────────────────────────────
// Fan-out query builder
// ─────────────────────────────────────────────────────────────────
function buildFanOutQueries(
  query: string,
  mode: "answer" | "investigate" | "research"
): string[] {
  switch (mode) {
    case "investigate":
      return [
        query,
        `${query} controversies risks lawsuits regulatory issues`,
        `${query} financial performance funding valuation`,
      ];
    case "research":
      return [
        query,
        `${query} analysis trends overview`,
        `${query} challenges risks opportunities`,
      ];
    case "answer":
    default:
      return [query, `${query} details analysis`];
  }
}
