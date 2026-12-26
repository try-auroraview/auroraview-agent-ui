import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";

function studioLiveSearchPlugin(): Plugin {
  return {
    name: "studio-live-search",
    configureServer(server) {
      server.middlewares.use("/__studio/search", async (req, res) => {
        const reqUrl = new URL(req.url ?? "", "http://127.0.0.1");
        const query = (reqUrl.searchParams.get("q") ?? "").trim();
        if (!query) {
          res.statusCode = 400;
          res.setHeader("Content-Type", "application/json; charset=utf-8");
          res.end(JSON.stringify({ error: "Missing search query parameter q." }));
          return;
        }
        const started = performance.now();
        try {
          const [ghResp, npmResp] = await Promise.all([
            fetch(`https://api.github.com/search/repositories?q=${encodeURIComponent(query)}&per_page=6`, {
              headers: {
                "Accept": "application/vnd.github+json",
                "User-Agent": "auroraview-agent-ui-studio",
              },
              signal: AbortSignal.timeout(6000),
            }),
            fetch(`https://registry.npmjs.org/-/v1/search?text=${encodeURIComponent(query)}&size=4`, {
              headers: { "Accept": "application/json" },
              signal: AbortSignal.timeout(6000),
            }),
          ]);
          const ghData = ghResp.ok ? await ghResp.json() as {
            total_count?: number;
            items?: Array<{
              full_name: string;
              html_url: string;
              description?: string;
              stargazers_count?: number;
              language?: string;
              topics?: string[];
            }>;
          } : { total_count: 0, items: [] };
          const npmData = npmResp.ok ? await npmResp.json() as {
            objects?: Array<{
              package?: {
                name: string;
                version?: string;
                description?: string;
                links?: { npm?: string };
                keywords?: string[];
              };
            }>;
          } : { objects: [] };

          const items = [
            ...(ghData.items ?? []).map((repo) => ({
              title: repo.full_name,
              url: repo.html_url,
              source: "GitHub",
              summary: repo.description || "No description provided.",
              meta: [
                repo.language || "Repository",
                typeof repo.stargazers_count === "number" ? `★ ${repo.stargazers_count}` : "",
              ].filter(Boolean).join(" · "),
              topics: (repo.topics ?? []).slice(0, 4),
            })),
            ...(npmData.objects ?? [])
              .filter((entry) => entry.package)
              .map((entry) => ({
                title: entry.package!.name,
                url: entry.package!.links?.npm ?? `https://www.npmjs.com/package/${encodeURIComponent(entry.package!.name)}`,
                source: "npm",
                summary: entry.package!.description || "npm package",
                meta: entry.package!.version ? `v${entry.package!.version}` : "package",
                topics: (entry.package!.keywords ?? []).slice(0, 4),
              })),
          ];

          res.statusCode = 200;
          res.setHeader("Content-Type", "application/json; charset=utf-8");
          res.end(JSON.stringify({
            query,
            fetchMs: Math.round(performance.now() - started),
            totalRepos: ghData.total_count ?? items.length,
            items,
          }));
        } catch (error) {
          res.statusCode = 502;
          res.setHeader("Content-Type", "application/json; charset=utf-8");
          res.end(JSON.stringify({
            error: error instanceof Error ? error.message : "Live search request failed",
          }));
        }
      });
    },
  };
}

export default defineConfig({
  root: fileURLToPath(new URL(".", import.meta.url)),
  base: "./",
  plugins: [studioLiveSearchPlugin()],
  build: {
    rollupOptions: {
      input: {
        studio: fileURLToPath(new URL("index.html", import.meta.url)),
        primitives: fileURLToPath(new URL("primitives.html", import.meta.url)),
        sandbox: fileURLToPath(new URL("sandbox.html", import.meta.url)),
        document: fileURLToPath(new URL("browser-document.html", import.meta.url)),
        mediaPreview: fileURLToPath(new URL("media-preview.html", import.meta.url)),
        transcript: fileURLToPath(new URL("transcript.html", import.meta.url)),
      },
    },
  },
});
