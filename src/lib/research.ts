import type { Source } from "@/lib/types";
import { stripHtml } from "@/lib/utils";

function uniqueSources(sources: Source[], limit = 7) {
  const seen = new Set<string>();
  return sources
    .filter((source) => {
      if (!source.url || !source.title || seen.has(source.url)) return false;
      seen.add(source.url);
      return true;
    })
    .slice(0, limit);
}

async function tavily(query: string): Promise<Source[]> {
  const key = process.env.TAVILY_API_KEY;
  if (!key) return [];
  const response = await fetch("https://api.tavily.com/search", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({ query, max_results: 7, search_depth: "advanced" }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw new Error(`Tavily search returned ${response.status}`);
  const data = (await response.json()) as {
    results?: Array<{ title?: string; url?: string; content?: string; published_date?: string }>;
  };
  return (data.results ?? []).map((item) => ({
    title: item.title ?? item.url ?? "Untitled result",
    url: item.url ?? "",
    snippet: item.content ?? "No preview supplied.",
    publishedAt: item.published_date,
    provider: "Tavily",
  }));
}

async function brave(query: string): Promise<Source[]> {
  const key = process.env.BRAVE_SEARCH_API_KEY;
  if (!key) return [];
  const response = await fetch(
    `https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(query)}&count=7`,
    {
      headers: { "X-Subscription-Token": key, Accept: "application/json" },
      signal: AbortSignal.timeout(15_000),
    },
  );
  if (!response.ok) throw new Error(`Brave search returned ${response.status}`);
  const data = (await response.json()) as {
    web?: { results?: Array<{ title?: string; url?: string; description?: string; age?: string }> };
  };
  return (data.web?.results ?? []).map((item) => ({
    title: stripHtml(item.title ?? "Untitled result"),
    url: item.url ?? "",
    snippet: stripHtml(item.description ?? "No preview supplied."),
    publishedAt: item.age,
    provider: "Brave",
  }));
}

async function duckDuckGo(query: string): Promise<Source[]> {
  const response = await fetch(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; KairoPersonalResearch/1.0)" },
    signal: AbortSignal.timeout(12_000),
  });
  if (!response.ok) throw new Error(`DuckDuckGo returned ${response.status}`);
  const html = await response.text();
  const blocks = html.split(/<div[^>]+class="[^"]*result\s+results_links/g).slice(1);
  const sources: Source[] = [];
  for (const block of blocks.slice(0, 7)) {
    const anchor = block.match(
      /<a[^>]+class="result__a"[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i,
    );
    if (!anchor) continue;
    let url = anchor[1].replace(/&amp;/g, "&");
    try {
      const parsed = new URL(url, "https://duckduckgo.com");
      url = parsed.searchParams.get("uddg") || parsed.toString();
    } catch {
      continue;
    }
    const snippet = block.match(/class="result__snippet"[^>]*>([\s\S]*?)<\/a>/i);
    sources.push({
      title: stripHtml(anchor[2]),
      url,
      snippet: stripHtml(snippet?.[1] ?? "Open the source to read the full result."),
      provider: "DuckDuckGo",
    });
  }
  return sources;
}

async function wikipedia(query: string): Promise<Source[]> {
  const endpoint = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
    query,
  )}&utf8=1&format=json&origin=*&srlimit=4`;
  const response = await fetch(endpoint, { signal: AbortSignal.timeout(10_000) });
  if (!response.ok) return [];
  const data = (await response.json()) as {
    query?: { search?: Array<{ title: string; snippet: string; pageid: number }> };
  };
  return (data.query?.search ?? []).map((item) => ({
    title: `${item.title} — Wikipedia`,
    url: `https://en.wikipedia.org/?curid=${item.pageid}`,
    snippet: stripHtml(item.snippet),
    provider: "Wikipedia",
  }));
}

async function hackerNews(query: string): Promise<Source[]> {
  const response = await fetch(
    `https://hn.algolia.com/api/v1/search?query=${encodeURIComponent(query)}&tags=story&hitsPerPage=3`,
    { signal: AbortSignal.timeout(10_000) },
  );
  if (!response.ok) return [];
  const data = (await response.json()) as {
    hits?: Array<{
      title?: string;
      url?: string;
      objectID: string;
      story_text?: string;
      created_at?: string;
      points?: number;
      num_comments?: number;
    }>;
  };
  return (data.hits ?? [])
    .filter((item) => item.title)
    .map((item) => ({
      title: `${item.title} — Hacker News`,
      url: item.url || `https://news.ycombinator.com/item?id=${item.objectID}`,
      snippet:
        stripHtml(item.story_text ?? "") ||
        `${item.points ?? 0} points and ${item.num_comments ?? 0} comments on Hacker News.`,
      publishedAt: item.created_at,
      provider: "Hacker News",
    }));
}

function isPrivateUrl(url: URL) {
  const host = url.hostname.toLowerCase();
  return (
    host === "localhost" ||
    host === "0.0.0.0" ||
    host === "::1" ||
    host.endsWith(".local") ||
    /^127\./.test(host) ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^169\.254\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host)
  );
}

async function readUrl(value: string): Promise<Source[]> {
  const url = new URL(value);
  if (!["http:", "https:"].includes(url.protocol) || isPrivateUrl(url)) {
    throw new Error("Only public http(s) URLs can be read.");
  }
  const response = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; KairoPersonalResearch/1.0)" },
    redirect: "follow",
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`The page returned ${response.status}`);
  const type = response.headers.get("content-type") ?? "";
  if (!type.includes("text") && !type.includes("html") && !type.includes("json")) {
    throw new Error("This reader supports public text, HTML, and JSON pages.");
  }
  const body = (await response.text()).slice(0, 600_000);
  const title = body.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1];
  return [
    {
      title: stripHtml(title ?? url.hostname),
      url: url.toString(),
      snippet: stripHtml(body).slice(0, 12_000),
      provider: "Direct page reader",
    },
  ];
}

export async function searchInternet(query: string): Promise<{
  sources: Source[];
  providers: string[];
  notice?: string;
}> {
  const clean = query.trim();
  if (clean.length < 2) throw new Error("Enter at least two characters to research.");
  if (/^https?:\/\//i.test(clean)) {
    return { sources: await readUrl(clean), providers: ["Direct page reader"] };
  }

  if (process.env.TAVILY_API_KEY || process.env.BRAVE_SEARCH_API_KEY) {
    const sources = process.env.TAVILY_API_KEY ? await tavily(clean) : await brave(clean);
    return {
      sources: uniqueSources(sources),
      providers: [process.env.TAVILY_API_KEY ? "Tavily" : "Brave"],
    };
  }

  const settled = await Promise.allSettled([
    duckDuckGo(clean),
    wikipedia(clean),
    hackerNews(clean),
  ]);
  const sources = uniqueSources(
    settled.flatMap((result) => (result.status === "fulfilled" ? result.value : [])),
  );
  const providers = ["DuckDuckGo", "Wikipedia", "Hacker News"].filter(
    (_, index) => settled[index].status === "fulfilled",
  );
  return {
    sources,
    providers,
    notice: sources.length
      ? "Keyless live search: results may be narrower than a dedicated search API."
      : "Live search providers did not return results. Try a more specific query or add TAVILY_API_KEY.",
  };
}
