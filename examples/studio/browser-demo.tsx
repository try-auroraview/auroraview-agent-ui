import { useEffect, useRef, useState } from "react";
import {
  AgentBrowser,
  AgentBrowserAuthPopover,
  AgentBrowserDownloadsPopover,
  AgentBrowserFrame,
  AgentBrowserPickerToggle,
  AgentBrowserViewportToggle,
  AgentLiveViewportWall,
  createAgentBrowserSearchResolver,
  type AgentBrowserDownloadItem,
  type AgentBrowserTab,
} from "../../src/index.js";
import { STUDIO_LIVE_CHANNELS } from "./viewport-icons-showcase.js";

const home = new URL("./browser-document.html", location.href).href;
const GOOGLE_SEARCH_HOST = "www.google.com";
const resolveSearchAddress = createAgentBrowserSearchResolver("https://www.google.com/search?q={query}");

interface SearchResultItem {
  title: string;
  url: string;
  source: string;
  summary: string;
  meta: string;
  topics: string[];
}

interface SearchState {
  loading: boolean;
  fetchMs?: number;
  totalRepos?: number;
  items?: SearchResultItem[];
  error?: string;
}

interface DemoTab extends AgentBrowserTab {
  history: string[];
  position: number;
  revision: number;
}

function parseGoogleQuery(rawUrl: string): string | undefined {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.hostname === GOOGLE_SEARCH_HOST && parsed.pathname === "/search") {
      return parsed.searchParams.get("q")?.trim() || undefined;
    }
  } catch { /* Ignore non-URL inputs */ }
}

const pageTitle = (url: string) => {
  const query = parseGoogleQuery(url);
  if (query) return `Google: ${query}`;
  try {
    return new URL(url).searchParams.has("page") ? "Camera handoff" : "Studio notes";
  } catch {
    return "Studio notes";
  }
};

const isPermittedDemoUrl = (url: string) => {
  try {
    const parsed = new URL(url);
    return parsed.origin === location.origin || Boolean(parseGoogleQuery(url));
  } catch {
    return false;
  }
};

const createTab = (url = home): DemoTab => ({
  id: crypto.randomUUID(),
  title: pageTitle(url),
  url,
  status: "loading",
  history: [url],
  position: 0,
  revision: 0,
});

export function StudioBrowser({ openRequest, onQuote }: {
  openRequest?: { id: string; url: string };
  onQuote: (tab: AgentBrowserTab) => void;
}) {
  const [tabs, setTabs] = useState<DemoTab[]>(() => [createTab()]);
  const [activeId, setActiveId] = useState<string>();
  const [searchByTab, setSearchByTab] = useState<Record<string, SearchState>>({});
  const [viewportSize, setViewportSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [pickerActive, setPickerActive] = useState(false);
  const [viewportAttached, setViewportAttached] = useState(false);
  const [signedIn, setSignedIn] = useState(true);
  const [downloads] = useState<readonly AgentBrowserDownloadItem[]>([
    { id: "dl-exr", fileName: "shot_140_beauty_v07.exr", state: "completed", bytesLabel: "18.4 MB" },
    { id: "dl-usd", fileName: "lighting_rig_v07.usda", state: "completed", bytesLabel: "42 KB" },
  ]);
  const [browserNote, setBrowserNote] = useState<string | null>(null);
  const shellRef = useRef<HTMLDivElement>(null);
  const frames = useRef(new Map<string, HTMLIFrameElement>());
  const consumed = useRef<string | undefined>(undefined);
  const fetchToken = useRef<Record<string, number>>({});

  useEffect(() => {
    const node = shellRef.current;
    if (!node) return;
    let raf = 0;
    const publish = () => {
      const rect = node.getBoundingClientRect();
      const w = Math.round(rect.width);
      const h = Math.round(rect.height);
      setViewportSize((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
    };
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(publish);
    });
    observer.observe(node);
    publish();
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
    };
  }, []);

  async function runLiveSearch(tabId: string, query: string) {
    const token = (fetchToken.current[tabId] ?? 0) + 1;
    fetchToken.current[tabId] = token;
    setSearchByTab((prev) => ({ ...prev, [tabId]: { loading: true } }));
    try {
      const resp = await fetch(`/__studio/search?q=${encodeURIComponent(query)}`);
      const payload = await resp.json() as {
        fetchMs?: number;
        totalRepos?: number;
        items?: SearchResultItem[];
        error?: string;
      };
      if (fetchToken.current[tabId] !== token) return;
      if (!resp.ok || payload.error) {
        throw new Error(payload.error || `HTTP ${resp.status}`);
      }
      setSearchByTab((prev) => ({
        ...prev,
        [tabId]: {
          loading: false,
          fetchMs: payload.fetchMs ?? 0,
          totalRepos: payload.totalRepos ?? payload.items?.length ?? 0,
          items: payload.items ?? [],
        },
      }));
      setTabs((items) => items.map((item) => (
        item.id === tabId ? { ...item, status: "ready", error: undefined } : item
      )));
    } catch (error) {
      if (fetchToken.current[tabId] !== token) return;
      const message = error instanceof Error ? error.message : "Search request failed";
      setSearchByTab((prev) => ({ ...prev, [tabId]: { loading: false, error: message } }));
      setTabs((items) => items.map((item) => (
        item.id === tabId ? { ...item, status: "ready" } : item
      )));
    }
  }

  function navigate(tabId: string, url: string, replace = false) {
    const permitted = isPermittedDemoUrl(url);
    const searchQuery = parseGoogleQuery(url);
    setTabs((items) => items.map((tab) => {
      if (tab.id !== tabId) return tab;
      const history = replace ? tab.history : [...tab.history.slice(0, tab.position + 1), url];
      return {
        ...tab,
        url,
        history,
        position: replace ? tab.position : history.length - 1,
        revision: tab.revision + 1,
        title: pageTitle(url),
        status: permitted ? "loading" : "error",
        error: permitted ? undefined : "This web demo embeds local pages and live search results. Connect a native AuroraView WebView for arbitrary origins.",
      };
    }));
    if (searchQuery) {
      void runLiveSearch(tabId, searchQuery);
    }
  }

  useEffect(() => {
    if (!openRequest || consumed.current === openRequest.id) return;
    consumed.current = openRequest.id;
    const tab = createTab(openRequest.url);
    setTabs((items) => [...items, tab]);
    setActiveId(tab.id);
    const query = parseGoogleQuery(openRequest.url);
    if (query) void runLiveSearch(tab.id, query);
  }, [openRequest]);

  useEffect(() => {
    function message(event: MessageEvent) {
      const tabId = [...frames.current].find(([, frame]) => frame.contentWindow === event.source)?.[0];
      if (!tabId || event.data?.type !== "studio-browser:navigate" || typeof event.data.url !== "string") return;
      try {
        const url = new URL(event.data.url);
        if (url.origin === location.origin && url.pathname.endsWith("/browser-document.html")) navigate(tabId, url.href);
      } catch { /* Ignore invalid messages from a document. */ }
    }
    window.addEventListener("message", message);
    return () => window.removeEventListener("message", message);
  }, []);

  function traverse(tabId: string, offset: number) {
    let targetSearch: string | undefined;
    setTabs((items) => items.map((tab) => {
      if (tab.id !== tabId) return tab;
      const position = tab.position + offset;
      if (position < 0 || position >= tab.history.length) return tab;
      const url = tab.history[position];
      const permitted = isPermittedDemoUrl(url);
      targetSearch = parseGoogleQuery(url);
      return {
        ...tab,
        position,
        url,
        title: pageTitle(url),
        status: permitted ? "loading" : "error",
        error: permitted ? undefined : "This web demo embeds local pages and live search results. Connect a native AuroraView WebView for arbitrary origins.",
        revision: tab.revision + 1,
      };
    }));
    if (targetSearch) void runLiveSearch(tabId, targetSearch);
  }

  const activeTab = tabs.find((t) => t.id === activeId) ?? tabs[0];
  const activeSearch = activeTab ? searchByTab[activeTab.id] : undefined;

  return <div ref={shellRef} className="studio-browser-shell">
    <div className="studio-browser-livebar">
      <span className="studio-browser-live-pill" data-testid="browser-live-size">
        Live Split · {viewportSize.w}×{viewportSize.h} px
      </span>
      <span className="studio-muted">
        {browserNote
          ? browserNote
          : activeSearch?.fetchMs != null
            ? `Live Search: ${activeSearch.fetchMs} ms · ${activeSearch.totalRepos ?? 0} repos`
            : "Try typing `dcc-mcp` or toggle DCC Viewport split"}
      </span>
    </div>
    <div className="studio-browser-split-host" data-vp-split={viewportAttached ? "true" : "false"}>
    <AgentBrowser
      tabs={tabs.map((tab) => ({ ...tab, canGoBack: tab.position > 0, canGoForward: tab.position + 1 < tab.history.length }))}
      activeTabId={activeId}
      resolveAddress={resolveSearchAddress}
      toolbarStart={
        <AgentBrowserPickerToggle
          active={pickerActive}
          onToggle={() => {
            setPickerActive((prev) => {
              const next = !prev;
              setBrowserNote(next ? "Element picker active — click any region to quote into agent" : null);
              return next;
            });
          }}
        />
      }
      toolbarEnd={
        <>
          <AgentBrowserViewportToggle
            attached={viewportAttached}
            onToggle={() => {
              setViewportAttached((prev) => !prev);
              setBrowserNote(!viewportAttached ? "Remote DCC live viewport attached alongside browser" : null);
            }}
          />
          <AgentBrowserAuthPopover
            status={{
              signedIn,
              profilePath: "profile/auroraview-studio-default",
              accountHint: signedIn ? "alex.chen@auroraview.studio" : "Guest browser profile",
              cdpPort: 9222,
              cdpConnected: signedIn,
            }}
            onLaunchSharedBrowser={() => {
              setSignedIn(true);
              setBrowserNote("Attached shared CDP session on :9222");
            }}
            onClearSession={() => {
              setSignedIn(false);
              setBrowserNote("Cleared browser session cookies");
            }}
          />
          <AgentBrowserDownloadsPopover
            downloads={downloads}
            onOpenFile={(id) => setBrowserNote(`Opened download ${id}`)}
            onRevealFile={(id) => setBrowserNote(`Revealed download ${id} in workspace`)}
          />
        </>
      }
      onSelect={setActiveId}
      onNew={() => { const tab = createTab(); setTabs((items) => [...items, tab]); setActiveId(tab.id); }}
      onClose={(id) => { setTabs((items) => items.filter((tab) => tab.id !== id)); setActiveId((active) => active === id ? undefined : active); }}
      onNavigate={({ tabId, url }) => navigate(tabId, url)}
      onBack={(id) => traverse(id, -1)}
      onForward={(id) => traverse(id, 1)}
      onReload={(id) => { const tab = tabs.find((item) => item.id === id); if (tab) navigate(id, tab.url, true); }}
      onQuote={(id) => { const tab = tabs.find((item) => item.id === id); if (tab) onQuote(tab); }}
      renderSurface={({ tab }) => {
        const source = tabs.find((item) => item.id === tab.id)!;
        if (source.status === "error") return null;
        const query = parseGoogleQuery(tab.url);
        if (query) {
          const state = searchByTab[tab.id];
          return <div className="studio-search-serp" data-testid="studio-search-serp">
            <div className="studio-search-banner">
              <div>
                <strong>Google Query: “{query}”</strong>
                <p className="studio-muted">
                  Live GitHub &amp; npm search index ({state?.fetchMs ?? "…"} ms · {state?.totalRepos ?? 0} GitHub matches).
                  Native AuroraView WebView2 renders google.com directly without iframe X-Frame-Options limits.
                </p>
              </div>
              <button type="button" className="studio-btn-secondary" onClick={() => navigate(tab.id, `https://www.google.com/search?q=${encodeURIComponent(query)}`, true)}>
                Refresh
              </button>
            </div>
            {state?.loading && <p className="studio-muted">Fetching live results for “{query}”…</p>}
            {state?.error && <p className="av-agent-browser-error" role="alert">{state.error}</p>}
            {!state?.loading && state?.items && <div className="studio-search-results">
              {state.items.map((item) => <article key={`${item.source}:${item.title}`} className="studio-search-card">
                <header className="studio-search-card-head">
                  <span className="studio-search-source">{item.source}</span>
                  <strong>{item.title}</strong>
                  <span className="studio-search-meta">{item.meta}</span>
                </header>
                <p className="studio-search-summary">{item.summary}</p>
                <div className="studio-search-card-foot">
                  <div className="studio-search-topics">
                    {item.topics.map((topic) => <span key={topic} className="studio-search-topic">{topic}</span>)}
                  </div>
                  <button type="button" className="studio-btn-secondary" onClick={() => onQuote({
                    ...tab,
                    title: `${item.title} (${item.source})`,
                    url: item.url,
                  })}>Quote</button>
                </div>
              </article>)}
            </div>}
          </div>;
        }
        const revision = source.revision;
        return <AgentBrowserFrame
          key={`${tab.id}:${revision}`}
          url={tab.url}
          title={tab.title}
          allowedOrigins={[location.origin]}
          iframeRef={(element) => { if (element) frames.current.set(tab.id, element); else frames.current.delete(tab.id); }}
          onLoad={() => setTabs((items) => items.map((item) => item.id === tab.id && item.revision === revision
            ? { ...item, status: "ready" } : item))}
        />;
      }}
    />
    {viewportAttached && (
      <div className="studio-browser-attached-vp" data-testid="browser-attached-viewport">
        <AgentLiveViewportWall
          channels={STUDIO_LIVE_CHANNELS}
          preset={2}
          sourceMode="remote"
          onCaptureChannel={(ch) => setBrowserNote(`Captured ${ch.label} from browser split`)}
        />
      </div>
    )}
    </div>
  </div>;
}
