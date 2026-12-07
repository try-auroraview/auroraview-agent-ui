import { useEffect, useRef, useState } from "react";
import { AgentBrowser, AgentBrowserFrame, type AgentBrowserTab } from "../../src/index.js";

const home = new URL("./browser-document.html", location.href).href;
interface DemoTab extends AgentBrowserTab { history: string[]; position: number; revision: number }
const pageTitle = (url: string) => new URL(url).searchParams.has("page") ? "Camera handoff" : "Studio notes";
const createTab = (url = home): DemoTab => ({ id: crypto.randomUUID(), title: pageTitle(url), url,
  status: "loading", history: [url], position: 0, revision: 0 });

export function StudioBrowser({ openRequest, onQuote }: {
  openRequest?: { id: string; url: string };
  onQuote: (tab: AgentBrowserTab) => void;
}) {
  const [tabs, setTabs] = useState<DemoTab[]>(() => [createTab()]);
  const [activeId, setActiveId] = useState<string>();
  const frames = useRef(new Map<string, HTMLIFrameElement>());
  const consumed = useRef<string | undefined>(undefined);

  function navigate(tabId: string, url: string, replace = false) {
    setTabs((items) => items.map((tab) => {
      if (tab.id !== tabId) return tab;
      const permitted = new URL(url).origin === location.origin;
      const history = replace ? tab.history : [...tab.history.slice(0, tab.position + 1), url];
      return { ...tab, url, history, position: replace ? tab.position : history.length - 1,
        revision: tab.revision + 1, title: pageTitle(url),
        status: permitted ? "loading" : "error", error: permitted ? undefined : "This web demo only embeds local pages. Connect a native host WebView for other sites." };
    }));
  }

  useEffect(() => {
    if (!openRequest || consumed.current === openRequest.id) return;
    consumed.current = openRequest.id;
    const tab = createTab(openRequest.url);
    setTabs((items) => [...items, tab]); setActiveId(tab.id);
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
    setTabs((items) => items.map((tab) => {
      if (tab.id !== tabId) return tab;
      const position = tab.position + offset;
      if (position < 0 || position >= tab.history.length) return tab;
      const url = tab.history[position];
      const permitted = new URL(url).origin === location.origin;
      return { ...tab, position, url, title: pageTitle(url), status: permitted ? "loading" : "error",
        error: permitted ? undefined : "This web demo only embeds local pages. Connect a native host WebView for other sites.",
        revision: tab.revision + 1 };
    }));
  }

  return <AgentBrowser tabs={tabs.map((tab) => ({ ...tab, canGoBack: tab.position > 0, canGoForward: tab.position + 1 < tab.history.length }))}
    activeTabId={activeId} onSelect={setActiveId}
    onNew={() => { const tab = createTab(); setTabs((items) => [...items, tab]); setActiveId(tab.id); }}
    onClose={(id) => { setTabs((items) => items.filter((tab) => tab.id !== id)); setActiveId((active) => active === id ? undefined : active); }}
    onNavigate={({ tabId, url }) => navigate(tabId, url)}
    onBack={(id) => traverse(id, -1)} onForward={(id) => traverse(id, 1)}
    onReload={(id) => { const tab = tabs.find((item) => item.id === id); if (tab) navigate(id, tab.url, true); }}
    onQuote={(id) => { const tab = tabs.find((item) => item.id === id); if (tab) onQuote(tab); }}
    renderSurface={({ tab }) => {
      const source = tabs.find((item) => item.id === tab.id)!;
      if (source.status === "error") return null;
      const revision = source.revision;
      return <AgentBrowserFrame key={`${tab.id}:${revision}`} url={tab.url} title={tab.title} allowedOrigins={[location.origin]}
        iframeRef={(element) => { if (element) frames.current.set(tab.id, element); else frames.current.delete(tab.id); }}
        onLoad={() => setTabs((items) => items.map((item) => item.id === tab.id && item.revision === revision
          ? { ...item, status: "ready" } : item))} />;
    }} />;
}
