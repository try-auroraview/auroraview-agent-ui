import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  AgentGeneratedImageCard,
  AgentLightbox,
  AgentMediaPreview,
  AgentThemeProvider,
  isSafeImageUrl,
  type AgentGalleryImage,
  type AgentGeneratedImageStatus,
  type AgentMediaSource,
} from "../../src/index.js";
import "../../src/styles.css";
import "./media-preview.css";

/** Deterministic tiny PNGs and playable constant-frame-rate clips; no network or DCC host needed. */
const BEAUTY_FIXTURE = "data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22160%22%20height%3D%2290%22%20viewBox%3D%220%200%20160%2090%22%3E%3Crect%20width%3D%22160%22%20height%3D%2290%22%20fill%3D%22%2318181b%22%2F%3E%3Ccircle%20cx%3D%2280%22%20cy%3D%2245%22%20r%3D%2228%22%20fill%3D%22%237cb4ff%22%2F%3E%3Ctext%20x%3D%228%22%20y%3D%2282%22%20fill%3D%22%23f0f0f2%22%20font-size%3D%2210%22%20font-family%3D%22sans-serif%22%3EAuroraView%20fixture%3C%2Ftext%3E%3C%2Fsvg%3E";
const CLAY_FIXTURE = "data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22160%22%20height%3D%2290%22%20viewBox%3D%220%200%20160%2090%22%3E%3Crect%20width%3D%22160%22%20height%3D%2290%22%20fill%3D%22%2318181b%22%2F%3E%3Ccircle%20cx%3D%2280%22%20cy%3D%2245%22%20r%3D%2228%22%20fill%3D%22%23b0b0b8%22%2F%3E%3Ctext%20x%3D%228%22%20y%3D%2282%22%20fill%3D%22%23f0f0f2%22%20font-size%3D%2210%22%20font-family%3D%22sans-serif%22%3EAuroraView%20fixture%3C%2Ftext%3E%3C%2Fsvg%3E";
const VIDEO_SRC = "/fixtures/frame-marker-60cfr.mp4";

const MEDIA_SOURCES: readonly AgentMediaSource[] = [
  { id: "beauty", kind: "image", src: BEAUTY_FIXTURE, alt: "Deterministic beauty pass", caption: "Beauty pass · Shot 140" },
  { id: "clay", kind: "image", src: CLAY_FIXTURE, alt: "Deterministic clay pass", caption: "Clay pass · Shot 140" },
  { id: "frame-marker-60", kind: "video", src: "/fixtures/frame-marker-60cfr.mp4", alt: "60 CFR numbered frame marker", caption: "60 CFR frame marker", fps: 60 },
  { id: "frame-marker-60-alt", kind: "video", src: "/fixtures/frame-marker-60cfr-alt.mp4", alt: "Alternate 60 CFR marker", caption: "Alternate 60 CFR clip", fps: 60 },
  { id: "variable-rate", kind: "video", src: VIDEO_SRC, alt: "Variable-rate clip", caption: "Unspecified-rate capture (time only)" },
  { id: "broken", kind: "image", src: "/fixtures/does-not-exist.png", alt: "Missing render" },
  { id: "unsafe", kind: "image", src: "javascript:alert(1)", alt: "Blocked source" },
];

const GALLERY_IMAGES: readonly AgentGalleryImage[] = MEDIA_SOURCES
  .filter((source) => source.kind === "image" && isSafeImageUrl(source.src))
  .map((source) => ({ id: source.id, src: source.src, alt: source.alt ?? source.id, caption: source.caption }));

function getInitialTheme(): "dark" | "light" {
  const param = new URLSearchParams(window.location.search).get("theme");
  return param === "light" ? "light" : "dark";
}

function MediaPreviewDemoContent() {
  const [theme, setTheme] = useState<"dark" | "light">(getInitialTheme);
  const [sourceIndex, setSourceIndex] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [frameReport, setFrameReport] = useState<{ time: number; frame?: number; fps?: number }>({ time: 0 });
  const [generationStatus, setGenerationStatus] = useState<AgentGeneratedImageStatus>("generating");
  const [knownProgress, setKnownProgress] = useState<number | undefined>(undefined);
  const [lastAction, setLastAction] = useState("Idle");
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);

  const activeSource = MEDIA_SOURCES[sourceIndex];

  return (
    <AgentThemeProvider config={{ theme }}>
      <main className="media-demo" data-agent-theme={theme}>
        <header className="media-demo-head">
          <div>
            <h1>Media Preview &amp; Generated-Image Cards</h1>
            <p>Deterministic fixtures with real zoom, source switching, retry, lightbox, and generation transitions.</p>
          </div>
          <button
            type="button"
            className="media-demo-theme"
            onClick={() => setTheme((value) => (value === "dark" ? "light" : "dark"))}
          >
            Theme: {theme}
          </button>
        </header>

        <div className="media-demo-grid">
          <div className="media-demo-column" data-testid="media-preview-column">
            <h2>AgentMediaPreview</h2>
            <div className="media-demo-picker" role="group" aria-label="Preview source fixture">
              {MEDIA_SOURCES.map((source, index) => (
                <button
                  key={source.id}
                  type="button"
                  data-fixture={source.id}
                  aria-pressed={index === sourceIndex}
                  onClick={() => {
                    setSourceIndex(index);
                    setZoom(1);
                    setLastAction(`Selected ${source.id}`);
                  }}
                >
                  {source.id}
                </button>
              ))}
            </div>
            <AgentMediaPreview
              sources={MEDIA_SOURCES}
              activeIndex={sourceIndex}
              onActiveIndexChange={(index) => {
                setSourceIndex(index);
                setZoom(1);
                setFrameReport({ time: 0 });
                setLastAction(`Switched to ${MEDIA_SOURCES[index].id}`);
              }}
              onFrameChange={(report) => setFrameReport(report)}
              zoom={zoom}
              onZoomChange={(next) => {
                setZoom(next);
                setLastAction(`Zoom ${Math.round(next * 100)}%`);
              }}
              onOpenExternal={(source) => setLastAction(`External: ${source.id}`)}
              onCopy={(source) => {
                setLastAction(`Copied ${source.id}`);
                setCopied(true);
              }}
              onOpenLightbox={(source) => {
                setLightboxIndex(Math.max(0, MEDIA_SOURCES.filter(item => item.kind === "image" && isSafeImageUrl(item.src)).findIndex(item => item.id === source.id)));
                setLastAction("Opened lightbox");
              }}
            />
            <p className="media-demo-readback" data-testid="preview-readback">
              {lastAction} · active={activeSource.id} · time={frameReport.time.toFixed(2)} · frame={frameReport.frame ?? "time-only"} · copy={copied ? "ok" : "idle"}
            </p>
          </div>

          <div className="media-demo-column" data-testid="generated-card-column">
            <h2>AgentGeneratedImageCard</h2>
            <div className="media-demo-picker" role="group" aria-label="Generation state fixture">
              <button
                type="button"
                data-generation="indeterminate"
                aria-pressed={generationStatus === "generating" && knownProgress === undefined}
                onClick={() => {
                  setGenerationStatus("generating");
                  setKnownProgress(undefined);
                  setLastAction("Generation indeterminate");
                }}
              >
                Indeterminate
              </button>
              <button
                type="button"
                data-generation="known"
                aria-pressed={generationStatus === "generating" && knownProgress !== undefined}
                onClick={() => {
                  setGenerationStatus("generating");
                  setKnownProgress(64);
                  setLastAction("Generation 64%");
                }}
              >
                Known progress
              </button>
              <button
                type="button"
                data-generation="ready"
                aria-pressed={generationStatus === "ready"}
                onClick={() => {
                  setGenerationStatus("ready");
                  setLastAction("Generation ready");
                }}
              >
                Ready
              </button>
              <button
                type="button"
                data-generation="failed"
                aria-pressed={generationStatus === "failed"}
                onClick={() => {
                  setGenerationStatus("failed");
                  setLastAction("Generation failed");
                }}
              >
                Failed
              </button>
            </div>
            <AgentGeneratedImageCard
              status={generationStatus}
              title="Shot 140 · Lookdev beauty"
              prompt="Brushed titanium drone on matte studio sweep"
              providerLabel="Host-provided renderer"
              progress={knownProgress}
              errorMessage="Renderer exited before writing the output frame"
              imageUrl={BEAUTY_FIXTURE}
              imageAlt="Generated brushed titanium drone"
              onRetry={() => {
                setGenerationStatus("generating");
                setKnownProgress(undefined);
                setLastAction("Retried generation");
              }}
              onOpen={() => setLastAction("Opened generated image")}
              onCopy={() => {
                setLastAction("Copied generated image");
                setCopied(true);
              }}
              onOpenLightbox={() => {
                setLightboxIndex(0);
                setLastAction("Opened generated lightbox");
              }}
            />
            <p className="media-demo-readback" data-testid="card-readback">
              {lastAction} · status={generationStatus}
            </p>
          </div>
        </div>

        <AgentLightbox
          images={GALLERY_IMAGES}
          activeIndex={lightboxIndex}
          onClose={() => setLightboxIndex(null)}
        />
      </main>
    </AgentThemeProvider>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <MediaPreviewDemoContent />
  </StrictMode>,
);
