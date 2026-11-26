export interface SearchResult {
  title: string
  url: string
  snippet: string
}

export interface SearchConfig {
  /** "wikipedia" needs no key. "tavily" uses its free monthly credits. */
  provider: 'wikipedia' | 'tavily'
  tavilyKey?: string
}

function stripHtml(input: string) {
  return input.replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&#39;/g, "'")
}

async function searchWikipedia(query: string, lang: string): Promise<SearchResult[]> {
  const host = lang === 'hi' ? 'hi.wikipedia.org' : 'en.wikipedia.org'
  const url = `https://${host}/w/api.php?action=query&list=search&format=json&srlimit=5&origin=*&srsearch=${encodeURIComponent(query)}`
  const res = await fetch(url, { headers: { 'User-Agent': 'OMEN-AI/1.0 (open-source companion app)' } })
  if (!res.ok) throw new Error(`Wikipedia search failed (HTTP ${res.status})`)
  const json = (await res.json()) as { query?: { search?: { title: string; snippet: string }[] } }
  return (json.query?.search ?? []).map((r) => ({
    title: r.title,
    url: `https://${host}/wiki/${encodeURIComponent(r.title.replace(/ /g, '_'))}`,
    snippet: stripHtml(r.snippet),
  }))
}

async function searchTavily(query: string, key: string): Promise<SearchResult[]> {
  const res = await fetch('https://api.tavily.com/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify({ query, max_results: 5, search_depth: 'basic' }),
  })
  if (res.status === 429 || res.status === 432) throw new Error('Tavily free search credits are used up for now.')
  if (!res.ok) throw new Error(`Tavily search failed (HTTP ${res.status})`)
  const json = (await res.json()) as { results?: { title: string; url: string; content: string }[] }
  return (json.results ?? []).map((r) => ({ title: r.title, url: r.url, snippet: r.content.slice(0, 400) }))
}

export async function runSearch(config: SearchConfig, query: string, lang: string) {
  if (config.provider === 'tavily' && config.tavilyKey) {
    return { provider: 'tavily', results: await searchTavily(query, config.tavilyKey) }
  }
  return { provider: 'wikipedia', results: await searchWikipedia(query, lang) }
}
