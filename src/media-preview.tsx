"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ComponentType,
  type CSSProperties,
  type ReactNode,
} from "react";
import { AgentProgressBar, AgentSkeleton } from "./ui-primitives.js";
import { useOverlayOcclusion } from "./overlay-context.js";
import {
  mediaFrameAt,
  mediaFrameNumber,
  resolveSourceFrameRate,
  type MediaFrameReport,
} from "./media-preview-frame.js";

function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

/** Blocks active-script schemes and host-file URLs while allowing http(s), blob, data:image, data:video, and relative paths. */
export function isSafeMediaUrl(url: string | undefined): boolean {
  if (typeof url !== "string") return false;
  const cleaned = url.replace(/[\u0000-\u001f\u007f]/gu, "").trim();
  if (!cleaned) return false;
  if (cleaned.startsWith("//")) return false;
  if (/^data:/i.test(cleaned)) return /^data:(?:image|video)\//i.test(cleaned);
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(cleaned)) return /^(https?|blob):/i.test(cleaned);
  return true;
}

export function formatMediaTimestamp(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const total = Math.floor(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  const mm = hours > 0 ? String(minutes).padStart(2, "0") : String(minutes);
  return `${hours > 0 ? `${hours}:` : ""}${mm}:${String(secs).padStart(2, "0")}`;
}

export { mediaFrameAt, mediaFrameNumber, resolveSourceFrameRate, type MediaFrameReport } from "./media-preview-frame.js";

/** A native host can reserve its surface for the lifetime of a modal preview. */
export const MediaPreviewGuard = createContext<ComponentType | null>(null);

/** Reserves overlay occlusion for a native modal without trapping page Tab navigation. */
export function AgentMediaPreviewGuard() {
  useOverlayOcclusion(true);
  return null;
}

export interface AgentMediaSource {
  /** Stable host artifact ID. Never array position or the opaque/refreshing source URL. */
  id: string;
  src: string;
  kind: "image" | "video";
  alt?: string;
  caption?: string;
  meta?: string;
  /** Optional source-declared constant frame rate. Only displayed when explicitly provided. */
  fps?: number;
}

export interface AgentMediaPreviewLabels {
  preview: string;
  empty: string;
  loading: string;
  loadError: string;
  unsafeUrl: string;
  retry: string;
  zoomIn: string;
  zoomOut: string;
  zoomReset: string;
  play: string;
  pause: string;
  mute: string;
  unmute: string;
  openExternal: string;
  copy: string;
  copied: string;
  copyFailed: string;
  openLightbox: string;
  previous: string;
  next: string;
  frame: string;
  sourceFps: string;
  mediaDuration: string;
  frameStep: string;
  frameRateUnavailable: string;
  seekUnavailable: string;
  framePrev: string;
  frameNext: string;
}

const defaultMediaPreviewLabels: AgentMediaPreviewLabels = {
  preview: "Media preview",
  empty: "No media to preview",
  loading: "Loading media…",
  loadError: "Failed to load media",
  seekUnavailable: "Seeking is not supported by the host",
  unsafeUrl: "Blocked unsafe media URL",
  retry: "Retry",
  zoomIn: "Zoom in",
  zoomOut: "Zoom out",
  zoomReset: "Reset zoom",
  play: "Play",
  pause: "Pause",
  mute: "Mute",
  unmute: "Unmute",
  openExternal: "Open externally",
  copy: "Copy media",
  copied: "Copied",
  copyFailed: "Copy failed",
  openLightbox: "Inspect in lightbox",
  previous: "Previous media",
  next: "Next media",
  frame: "Frame",
  sourceFps: "{fps} FPS (source)",
  mediaDuration: "Media duration",
  frameStep: "Frame step ({seconds} s)",
  frameRateUnavailable: "Frame rate not provided by source",
  framePrev: "Previous frame ({seconds} s)",
  frameNext: "Next frame ({seconds} s)",
};

export interface AgentMediaPreviewProps {
  sources: readonly AgentMediaSource[];
  activeIndex?: number;
  onActiveIndexChange?: (index: number) => void;
  zoom?: number;
  onZoomChange?: (zoom: number) => void;
  minZoom?: number;
  maxZoom?: number;
  zoomStep?: number;
  onOpenExternal?: (source: AgentMediaSource) => void;
  onCopy?: (source: AgentMediaSource) => void | Promise<void>;
  onOpenLightbox?: (source: AgentMediaSource) => void;
  renderActions?: (source: AgentMediaSource) => ReactNode;
  /** Host seek handler; omit for native media elements. Return false when seeking is unavailable. */
  onSeek?: (source: AgentMediaSource, seconds: number) => boolean | void;
  /** Emits timestamp/frame reports computed from the active source's declared FPS. */
  onFrameChange?: (report: MediaFrameReport) => void;
  /** Host reload handler for retry; receive the exact unchanged source. Return true to handle reload, false/undefined to reload natively. */
  onRetry?: (source: AgentMediaSource) => boolean | void;
  /** Native host overlay guard reserved only while a modal preview is mounted. */
  guard?: ComponentType | null;
  labels?: Partial<AgentMediaPreviewLabels>;
  className?: string;
}

export const MEDIA_PREVIEW_MIN_ZOOM = 0.25;
export const MEDIA_PREVIEW_MAX_ZOOM = 4;
const MEDIA_PREVIEW_ZOOM_STEP = 0.25;

const clampZoom = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Host-neutral image/video preview stage with zoom, load/retry, playback, and optional source FPS. */
export function AgentMediaPreview({
  sources,
  activeIndex,
  onActiveIndexChange,
  zoom: controlledZoom,
  onZoomChange,
  minZoom = MEDIA_PREVIEW_MIN_ZOOM,
  maxZoom = MEDIA_PREVIEW_MAX_ZOOM,
  zoomStep = MEDIA_PREVIEW_ZOOM_STEP,
  onOpenExternal,
  onCopy,
  onOpenLightbox,
  renderActions,
  onSeek,
  onRetry,
  onFrameChange,
  guard,
  labels,
  className,
}: AgentMediaPreviewProps) {
  const text = { ...defaultMediaPreviewLabels, ...labels };
  const contextGuard = useContext(MediaPreviewGuard);
  const Guard = guard !== undefined ? guard : contextGuard;
  const titleId = useId();
  const statusId = useId();
  const imgRef = useRef<HTMLImageElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const [internalActiveId, setInternalActiveId] = useState<string | undefined>(sources[0]?.id);
  const isIndexControlled = activeIndex !== undefined;
  const controlledIndex = isIndexControlled
    ? Math.max(0, Math.min(sources.length - 1, activeIndex))
    : undefined;
  const index = controlledIndex !== undefined
    ? controlledIndex
    : Math.max(0, sources.findIndex((item) => item.id === internalActiveId));
  const source = sources[index];

  const [internalZoom, setInternalZoom] = useState(1);
  const isZoomControlled = controlledZoom !== undefined;
  const zoom = isZoomControlled
    ? clampZoom(controlledZoom, minZoom, maxZoom)
    : clampZoom(internalZoom, minZoom, maxZoom);

  const [loadState, setLoadState] = useState<"loading" | "ready" | "error">("loading");
  const [attempt, setAttempt] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "failed">("idle");
  const [seekUnavailable, setSeekUnavailable] = useState(false);
  const [seekable, setSeekable] = useState<{ start: number; end: number } | null>(null);

  // Identity is the host artifact ID, never the array position or opaque/refreshing URL.
  // A refreshed URL for the same artifact keeps the rendered stage mounted, while a
  // changed URL after a load error resets the error state so the signed source is retried.
  const sourceKey = source ? `${source.id}:${source.kind}:${source.src}:${attempt}` : "";

  useEffect(() => {
    setLoadState(source ? "loading" : "ready");
    setPlaying(false);
    setMuted(false);
    setCurrentTime(0);
    setDuration(0);
    setCopyStatus("idle");
    setSeekUnavailable(false);
    setSeekable(null);
  }, [sourceKey]);

  const setZoom = useCallback(
    (next: number) => {
      const clamped = clampZoom(next, minZoom, maxZoom);
      if (!isZoomControlled) setInternalZoom(clamped);
      onZoomChange?.(clamped);
    },
    [isZoomControlled, maxZoom, minZoom, onZoomChange],
  );

  const setIndex = useCallback(
    (next: number) => {
      if (!sources.length) return;
      const clamped = ((next % sources.length) + sources.length) % sources.length;
      if (!isIndexControlled) setInternalActiveId(sources[clamped]?.id);
      onActiveIndexChange?.(clamped);
    },
    [isIndexControlled, onActiveIndexChange, sources],
  );

  const retry = useCallback(() => {
    if (source && onRetry?.(source) === true) return;
    setAttempt((value) => value + 1);
  }, [onRetry, source]);

  // Re-evaluate a cached image that finished before React attached onLoad; happy-dom
  // reports complete=true with naturalWidth=0 for non-decoded data URLs, so only
  // trust a positive naturalWidth here and let onError signal genuine failures.
  useEffect(() => {
    if (source?.kind !== "image" || !imgRef.current) return;
    if (imgRef.current.complete && imgRef.current.naturalWidth > 0) {
      setLoadState("ready");
    }
  }, [source?.kind, sourceKey]);

  const safe = source ? isSafeMediaUrl(source.src) : false;
  const hasSources = sources.length > 0;
  const canNavigate = sources.length > 1;
  const knownFps = resolveSourceFrameRate(source?.fps);
  const frameStepSeconds = knownFps ? 1 / knownFps : undefined;
  const frameNumber = mediaFrameNumber(currentTime, knownFps);

  function togglePlayback() {
    const video = videoRef.current;
    if (!video) return;
    if (playing || !video.paused) {
      video.pause();
      setPlaying(false);
    } else {
      // onPlay updates the state; do not await play(), which can stay pending until media data arrives.
      const result = video.play();
      if (result && typeof result.catch === "function") {
        result.catch(() => setPlaying(false));
      }
    }
  }

  function toggleMute() {
    const video = videoRef.current;
    if (!video) return;
    video.muted = !video.muted;
    setMuted(video.muted);
  }

  const seekTo = useCallback(
    (next: number) => {
      const upper = seekable ? seekable.end : duration;
      const lower = seekable ? seekable.start : 0;
      const clamped = Math.max(lower, Math.min(upper > 0 ? upper : lower, next));
      if (seekable && clamped <= lower && next < lower) {
        setSeekUnavailable(true);
        return;
      }
      if (onSeek && source) {
        if (onSeek(source, clamped) === false) {
          setSeekUnavailable(true);
          return;
        }
        setSeekUnavailable(false);
      } else if (videoRef.current && seekable) {
        try {
          videoRef.current.currentTime = clamped;
          setSeekUnavailable(false);
        } catch {
          setSeekUnavailable(true);
          return;
        }
      } else {
        setSeekUnavailable(true);
        return;
      }
      setCurrentTime(clamped);
    },
    [duration, onSeek, seekable, source],
  );

  const atLastFrame = duration > 0 && frameStepSeconds !== undefined
    ? currentTime + frameStepSeconds > duration + 1e-6
    : false;

  function stepFrame(direction: -1 | 1) {
    if (!frameStepSeconds) return;
    if (direction === 1 && atLastFrame) return;
    videoRef.current?.pause();
    setPlaying(false);
    seekTo(currentTime + direction * frameStepSeconds);
  }

  async function handleCopy() {
    if (!source || !onCopy) return;
    try {
      await onCopy(source);
      setCopyStatus("copied");
    } catch {
      setCopyStatus("failed");
    }
  }

  const statusText =
    !hasSources ? text.empty
      : !safe ? text.unsafeUrl
        : loadState === "error" ? text.loadError
          : loadState === "loading" ? text.loading
            : copyStatus === "copied" ? `${text.preview} — ${text.copied}`
              : copyStatus === "failed" ? `${text.preview} — ${text.copyFailed}`
                : source?.caption ?? source?.alt ?? text.preview;

  const mediaStyle: CSSProperties = { transform: `scale(${zoom})` };
  const isVideo = source?.kind === "video";

  return (
    <>
      {Guard && <Guard />}
      <section
      className={cx("av-agent-media-preview", className)}
      data-kind={source?.kind ?? "empty"}
      data-load-state={hasSources ? (safe ? loadState : "error") : "empty"}
      aria-labelledby={titleId}
    >
      <header className="av-agent-media-preview-header">
        <div className="av-agent-media-preview-heading">
          <h3 id={titleId} className="av-agent-media-preview-title">
            {source?.caption ?? source?.alt ?? text.preview}
          </h3>
          {source?.meta && <small className="av-agent-media-preview-meta">{source.meta}</small>}
        </div>
        {hasSources && (
          <div className="av-agent-media-preview-toolbar" role="toolbar" aria-label={text.preview}>
            <div className="av-agent-media-preview-zoom" role="group" aria-label={text.zoomReset}>
              <button
                type="button"
                className="av-agent-media-btn"
                data-action="zoom-out"
                aria-label={text.zoomOut}
                title={text.zoomOut}
                disabled={zoom <= minZoom}
                onClick={() => setZoom(zoom - zoomStep)}
              >
                −
              </button>
              <button
                type="button"
                className="av-agent-media-btn av-agent-media-zoom-value av-agent-tabular"
                data-action="zoom-reset"
                aria-label={`${Math.round(zoom * 100)}% — ${text.zoomReset}`}
                title={text.zoomReset}
                onClick={() => setZoom(1)}
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                type="button"
                className="av-agent-media-btn"
                data-action="zoom-in"
                aria-label={text.zoomIn}
                title={text.zoomIn}
                disabled={zoom >= maxZoom}
                onClick={() => setZoom(zoom + zoomStep)}
              >
                +
              </button>
            </div>
            {onOpenExternal && (
              <button
                type="button"
                className="av-agent-media-btn"
                data-action="open-external"
                aria-label={text.openExternal}
                title={text.openExternal}
                onClick={() => onOpenExternal(source)}
              >
                {text.openExternal}
              </button>
            )}
            {onCopy && (
              <button
                type="button"
                className="av-agent-media-btn"
                data-action="copy"
                aria-label={copyStatus === "copied" ? text.copied : text.copy}
                title={copyStatus === "copied" ? text.copied : text.copy}
                onClick={() => void handleCopy()}
              >
                {copyStatus === "copied" ? text.copied : copyStatus === "failed" ? text.copyFailed : text.copy}
              </button>
            )}
            {onOpenLightbox && source.kind === "image" && (
              <button
                type="button"
                className="av-agent-media-btn"
                data-action="open-lightbox"
                aria-label={text.openLightbox}
                title={text.openLightbox}
                onClick={() => onOpenLightbox(source)}
              >
                {text.openLightbox}
              </button>
            )}
            {renderActions?.(source)}
          </div>
        )}
      </header>

      <div className="av-agent-media-preview-stage" role="group" aria-label={text.preview}>
        {canNavigate && (
          <button
            type="button"
            className="av-agent-media-nav av-agent-media-prev"
            data-action="previous"
            aria-label={text.previous}
            title={text.previous}
            onClick={() => setIndex(index - 1)}
          >
            <span aria-hidden="true">‹</span>
          </button>
        )}

        <div className="av-agent-media-preview-viewport" data-source-id={source?.id}>
          {!hasSources ? (
            <div className="av-agent-media-preview-empty">{text.empty}</div>
          ) : !safe ? (
            <div className="av-agent-media-preview-fallback" role="alert">{text.unsafeUrl}</div>
          ) : loadState === "error" ? (
            <div className="av-agent-media-preview-fallback" role="alert">
              <span>{text.loadError}</span>
              <button
                type="button"
                className="av-agent-media-btn av-agent-media-retry"
                data-action="retry"
                onClick={retry}
              >
                {text.retry}
              </button>
            </div>
          ) : source.kind === "image" ? (
            <img
              key={`img:${sourceKey}`}
              ref={imgRef}
              className="av-agent-media-preview-content"
              src={source.src}
              alt={source.alt ?? source.caption ?? text.preview}
              style={mediaStyle}
              data-zoom={String(zoom)}
              onLoad={() => setLoadState("ready")}
              onError={() => setLoadState("error")}
            />
          ) : (
            <video
              key={`video:${sourceKey}`}
              ref={videoRef}
              className="av-agent-media-preview-content"
              src={source.src}
              aria-label={source.alt ?? source.caption ?? text.preview}
              style={mediaStyle}
              data-zoom={String(zoom)}
              playsInline
              preload="metadata"
              onLoadedMetadata={(event) => {
                const video = event.currentTarget;
                setDuration(Number.isFinite(video.duration) ? video.duration : 0);
                const ranges = video.seekable;
                setSeekable(ranges && ranges.length > 0
                  ? { start: ranges.start(0), end: ranges.end(ranges.length - 1) }
                  : null);
                setLoadState("ready");
              }}
              onTimeUpdate={(event) => {
                setCurrentTime(event.currentTarget.currentTime);
                onFrameChange?.(mediaFrameAt(event.currentTarget.currentTime, knownFps));
              }}
              onSeeked={(event) => {
                setCurrentTime(event.currentTarget.currentTime);
                onFrameChange?.(mediaFrameAt(event.currentTarget.currentTime, knownFps));
              }}
              onPlay={() => setPlaying(true)}
              onPause={() => setPlaying(false)}
              onEnded={() => setPlaying(false)}
              onError={() => setLoadState("error")}
            />
          )}
        </div>

        {canNavigate && (
          <button
            type="button"
            className="av-agent-media-nav av-agent-media-next"
            data-action="next"
            aria-label={text.next}
            title={text.next}
            onClick={() => setIndex(index + 1)}
          >
            <span aria-hidden="true">›</span>
          </button>
        )}
      </div>

      <p id={statusId} className="av-agent-media-preview-status" role="status" aria-live="polite">
        {statusText}
      </p>

      {safe && isVideo && loadState !== "error" && (
        <footer className="av-agent-media-preview-controls">
          <div className="av-agent-media-transport" role="group" aria-label={text.play}>
            <button
              type="button"
              className="av-agent-media-btn"
              data-action="play-pause"
              aria-label={playing ? text.pause : text.play}
              title={playing ? text.pause : text.play}
              onClick={togglePlayback}
            >
              {playing ? text.pause : text.play}
            </button>
            <button
              type="button"
              className="av-agent-media-btn"
              data-action="mute-toggle"
              aria-label={muted ? text.unmute : text.mute}
              title={muted ? text.unmute : text.mute}
              aria-pressed={muted}
              onClick={toggleMute}
            >
              {muted ? text.unmute : text.mute}
            </button>
          </div>

          <div className="av-agent-media-timeline">
            <span className="av-agent-media-time av-agent-tabular" aria-label={text.mediaDuration}>
              {formatMediaTimestamp(currentTime)} / {formatMediaTimestamp(duration)}
            </span>
            <input
              type="range"
              className="av-agent-media-scrubber"
              aria-label={text.mediaDuration}
              min={0}
              max={seekable ? seekable.end : (duration > 0 ? duration : 0)}
              step={frameStepSeconds ?? "any"}
              value={Math.min(currentTime, seekable ? seekable.end : (duration > 0 ? duration : 0))}
              disabled={!seekable && duration <= 0}
              onInput={(event) => seekTo(Number(event.currentTarget.value))}
              onChange={(event) => seekTo(Number(event.currentTarget.value))}
            />
          </div>
          {seekUnavailable && (
            <span className="av-agent-media-seek-unavailable" role="status">{text.seekUnavailable}</span>
          )}

          {frameStepSeconds !== undefined && (
            <div className="av-agent-media-frame-controls" role="group" aria-label={text.frame}>
              <button
                type="button"
                className="av-agent-media-btn"
                data-action="frame-prev"
                aria-label={text.framePrev.replace("{seconds}", frameStepSeconds.toFixed(3))}
                title={text.framePrev.replace("{seconds}", frameStepSeconds.toFixed(3))}
                disabled={currentTime <= 0}
                onClick={() => stepFrame(-1)}
              >
                ◀| {text.frame}
              </button>
              {frameNumber !== undefined && (
                <span className="av-agent-media-frame-number av-agent-tabular" aria-live="off">
                  {frameNumber}
                </span>
              )}
              <button
                type="button"
                className="av-agent-media-btn"
                data-action="frame-next"
                aria-label={text.frameNext.replace("{seconds}", frameStepSeconds.toFixed(3))}
                title={text.frameNext.replace("{seconds}", frameStepSeconds.toFixed(3))}
                disabled={atLastFrame}
                onClick={() => stepFrame(1)}
              >
                |▶
              </button>
              <span className="av-agent-media-fps av-agent-tabular" data-fps={String(knownFps)}>
                {text.sourceFps.replace("{fps}", String(knownFps))}
              </span>
            </div>
          )}
          {frameStepSeconds === undefined && (
            <span className="av-agent-media-fps-unavailable">{text.frameRateUnavailable}</span>
          )}
        </footer>
      )}

      {loadState === "loading" && safe && (
        <div className="av-agent-media-preview-loading" aria-hidden="true">
          <AgentProgressBar indeterminate label={text.loading} size="sm" />
        </div>
      )}
      </section>
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* AgentGeneratedImageCard                                                    */
/* -------------------------------------------------------------------------- */

export type AgentGeneratedImageStatus = "generating" | "ready" | "failed";

export interface AgentGeneratedImageCardLabels {
  card: string;
  generating: string;
  ready: string;
  failed: string;
  progress: string;
  indeterminateProgress: string;
  prompt: string;
  provider: string;
  image: string;
  retry: string;
  open: string;
  copy: string;
  copied: string;
  copyFailed: string;
  lightbox: string;
  unsafeUrl: string;
  loadError: string;
}

const defaultGeneratedImageLabels: AgentGeneratedImageCardLabels = {
  card: "Generated image",
  generating: "Generating…",
  ready: "Ready",
  failed: "Failed",
  progress: "Generation progress",
  indeterminateProgress: "Generating image — progress unknown",
  prompt: "Prompt",
  provider: "Provider",
  image: "Generated image preview",
  retry: "Retry",
  open: "Open image",
  copy: "Copy image",
  copied: "Copied",
  copyFailed: "Copy failed",
  lightbox: "Inspect in lightbox",
  unsafeUrl: "Blocked unsafe image URL",
  loadError: "Failed to load image",
};

export interface AgentGeneratedImageCardProps {
  status: AgentGeneratedImageStatus;
  title?: string;
  prompt?: string;
  imageUrl?: string;
  imageAlt?: string;
  providerLabel?: string;
  /** Known 0–100 progress. Omit when progress is unknown (renders indeterminate, never a guessed percentage). */
  progress?: number;
  errorMessage?: string;
  onRetry?: () => void;
  onOpen?: () => void;
  onCopy?: () => void | Promise<void>;
  onOpenLightbox?: () => void;
  renderActions?: (status: AgentGeneratedImageStatus) => ReactNode;
  labels?: Partial<AgentGeneratedImageCardLabels>;
  className?: string;
}

/** Provider-neutral generated-image presentation layered on the existing streaming, progress, and gallery primitives. */
export function AgentGeneratedImageCard({
  status,
  title,
  prompt,
  imageUrl,
  imageAlt,
  providerLabel,
  progress,
  errorMessage,
  onRetry,
  onOpen,
  onCopy,
  onOpenLightbox,
  renderActions,
  labels,
  className,
}: AgentGeneratedImageCardProps) {
  const text = { ...defaultGeneratedImageLabels, ...labels };
  const titleId = useId();
  const bodyId = useId();
  const [attempt, setAttempt] = useState(0);
  const [loadState, setLoadState] = useState<"loading" | "ready" | "error">("loading");
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "failed">("idle");

  const ready = status === "ready";
  const safeUrl = ready && imageUrl ? isSafeMediaUrl(imageUrl) : false;
  const knownProgress = status === "generating" && typeof progress === "number" && Number.isFinite(progress)
    ? Math.max(0, Math.min(100, progress))
    : undefined;
  const imageKey = `${imageUrl ?? ""}:${attempt}`;

  useEffect(() => {
    setLoadState("loading");
    setCopyStatus("idle");
  }, [imageKey, status]);

  const imgRef = useRef<HTMLImageElement | null>(null);
  useEffect(() => {
    if (!ready || !safeUrl || !imgRef.current) return;
    if (imgRef.current.complete && imgRef.current.naturalWidth > 0) {
      setLoadState("ready");
    }
  }, [ready, safeUrl, imageKey]);

  const statusLabel = text[status];
  const imageAccessibleName = imageAlt ?? title ?? text.image;
  const showImage = ready && Boolean(imageUrl) && safeUrl && loadState !== "error";
  const actions = renderActions?.(status);
  const hasFooterActions = Boolean(
    (status === "failed" && onRetry) ||
    (showImage && (onOpen || onCopy || onOpenLightbox)) ||
    actions,
  );

  async function handleCopy() {
    if (!onCopy) return;
    try {
      await onCopy();
      setCopyStatus("copied");
    } catch {
      setCopyStatus("failed");
    }
  }

  function handleRetry() {
    setAttempt((value) => value + 1);
    onRetry?.();
  }

  return (
    <article
      className={cx("av-agent-generated-image", className)}
      data-status={status}
      aria-labelledby={titleId}
      aria-busy={status === "generating" || undefined}
    >
      {status === "generating" && (
        <div className="av-agent-generated-image-progress" role="status" aria-live="polite">
          <span className="av-agent-generated-image-progress-label">
            {knownProgress === undefined ? text.indeterminateProgress : text.progress}
          </span>
          <AgentProgressBar
            value={knownProgress}
            indeterminate={knownProgress === undefined}
            label={`${title ?? text.card}: ${knownProgress === undefined ? text.indeterminateProgress : text.progress}`}
            showValue={knownProgress !== undefined}
            size="sm"
          />
        </div>
      )}

      <header className="av-agent-generated-image-header">
        <h3 id={titleId} className="av-agent-generated-image-title">
          {title ?? text.card}
        </h3>
        <span className="av-agent-generated-image-status" role="status" aria-live="polite">
          {statusLabel}
        </span>
      </header>

      {(prompt || providerLabel) && (
        <div className="av-agent-generated-image-meta">
          {prompt && (
            <p className="av-agent-generated-image-prompt">
              <span className="av-agent-generated-image-meta-label">{text.prompt}: </span>
              {prompt}
            </p>
          )}
          {providerLabel && <span className="av-agent-generated-image-provider">{text.provider}: {providerLabel}</span>}
        </div>
      )}

      <div id={bodyId} className="av-agent-generated-image-body">
        {status === "generating" && (
          <div className="av-agent-generated-image-skeleton" role="img" aria-label={text.generating}>
            <AgentSkeleton variant="rect" className="av-agent-generated-image-skeleton-bar" />
          </div>
        )}

        {status === "failed" && (
          <div className="av-agent-generated-image-error" role="alert">
            <span>{errorMessage ?? text.failed}</span>
          </div>
        )}

        {ready && !imageUrl && (
          <div className="av-agent-generated-image-empty" role="status">{text.loadError}</div>
        )}

        {ready && imageUrl && !safeUrl && (
          <div className="av-agent-generated-image-error" role="alert">{text.unsafeUrl}</div>
        )}

        {ready && imageUrl && safeUrl && loadState === "error" && (
          <div className="av-agent-generated-image-error" role="alert">
            <span>{text.loadError}</span>
            <button
              type="button"
              className="av-agent-media-btn"
              data-action="retry-image"
              onClick={handleRetry}
            >
              {text.retry}
            </button>
          </div>
        )}

        {showImage && (
          <div className="av-agent-generated-image-frame">
            <img
              key={`gen:${imageKey}`}
              ref={imgRef}
              className="av-agent-generated-image-img"
              src={imageUrl}
              alt={imageAccessibleName}
              onLoad={() => setLoadState("ready")}
              onError={() => setLoadState("error")}
            />
          </div>
        )}
      </div>

      {hasFooterActions && (
        <footer className="av-agent-generated-image-actions">
          {status === "failed" && onRetry && (
            <button
              type="button"
              className="av-agent-media-btn"
              data-action="retry"
              onClick={handleRetry}
            >
              {text.retry}
            </button>
          )}
          {showImage && onOpen && (
            <button type="button" className="av-agent-media-btn" data-action="open" onClick={onOpen}>
              {text.open}
            </button>
          )}
          {showImage && onOpenLightbox && (
            <button
              type="button"
              className="av-agent-media-btn"
              data-action="lightbox"
              onClick={onOpenLightbox}
            >
              {text.lightbox}
            </button>
          )}
          {showImage && onCopy && (
            <button
              type="button"
              className="av-agent-media-btn"
              data-action="copy"
              aria-label={copyStatus === "copied" ? text.copied : text.copy}
              onClick={() => void handleCopy()}
            >
              {copyStatus === "copied" ? text.copied : copyStatus === "failed" ? text.copyFailed : text.copy}
            </button>
          )}
          {actions}
        </footer>
      )}
    </article>
  );
}
