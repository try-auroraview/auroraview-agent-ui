export interface AgentBrowserLabels {
  browser: string;
  more?: string;
  placeholder?: string;
  allTabs?: string;
  tabs: string;
  newTab: string;
  closeTab: string;
  back: string;
  forward: string;
  reload: string;
  stop: string;
  address: string;
  navigate: string;
  openExternal: string;
  quote: string;
  loading: string;
  invalidAddress: string;
  empty: string;
  frameBlocked: string;
  zoomOut?: string;
  zoomIn?: string;
  zoomReset?: string;
}

export interface AgentBrowserTab {
  id: string;
  title: string;
  url: string;
  status: "idle" | "loading" | "ready" | "error";
  canGoBack?: boolean;
  canGoForward?: boolean;
  error?: string;
}

export interface AgentBrowserNavigation {
  tabId: string;
  url: string;
}

/** Resolve an address, never a search or executable URL. Hosts may supply a search resolver. */
export function resolveAgentBrowserAddress(input: string): string | undefined {
  const value = input.trim();
  if (!value || /[\u0000-\u001f\u007f]/u.test(value)) return;
  if (value === "about:blank") return value;
  const loopback = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?(?:[/?#]|$)/iu.test(value);
  const hostname = /^(?:[a-z0-9-]+\.)+[a-z0-9-]+(?::\d+)?(?:[/?#]|$)/iu.test(value);
  const withScheme = /^https?:\/\//iu.test(value);
  if (!loopback && !hostname && !withScheme) return;
  try {
    const url = new URL(withScheme ? value : `${loopback ? "http" : "https"}://${value}`);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return;
    return url.href;
  } catch {
    return;
  }
}

/** Build a safe search-capable address resolver for `AgentBrowserProps.resolveAddress`. */
export function createAgentBrowserSearchResolver(
  template = "https://www.google.com/search?q={query}",
): (input: string) => string | undefined {
  return (input: string) => {
    const value = input.trim();
    if (!value || /[\u0000-\u001f\u007f]/u.test(value)) return;
    if (value === "about:blank") return value;
    if (/^(?:javascript|vbscript|data|file|blob|filesystem|about):/iu.test(value)) return;
    if (/^https?:\/\//iu.test(value)) return resolveAgentBrowserAddress(value);
    const direct = resolveAgentBrowserAddress(value);
    if (direct) return direct;
    const candidate = template.includes("{query}")
      ? template.replace("{query}", encodeURIComponent(value))
      : `${template}${encodeURIComponent(value)}`;
    return resolveAgentBrowserAddress(candidate);
  };
}
