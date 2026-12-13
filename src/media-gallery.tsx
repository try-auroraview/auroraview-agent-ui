"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { useOverlayOcclusion } from "./overlay-context.js";

export interface AgentGalleryImage {
  id: string;
  src: string;
  alt: string;
  caption?: string;
  width?: number;
  height?: number;
  badge?: string;
  meta?: string;
}

/**
 * Validates that an image URL uses a safe source (`https:`, `http:`, `blob:`, `data:image/`,
 * or a standard relative path) and blocks active script schemes such as `javascript:` / `vbscript:`.
 */
export function isSafeImageUrl(url: string): boolean {
  if (typeof url !== "string") return false;
  const cleaned = url.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  if (!cleaned) return false;
  if (cleaned.startsWith("//")) return false;
  if (/^data:/i.test(cleaned)) return /^data:image\//i.test(cleaned);
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(cleaned)) {
    return /^(https?|blob):/i.test(cleaned);
  }
  return true;
}

export interface AgentImageGalleryLabels {
  gallery: string;
  viewedImages: string;
  viewedSingleImage: string;
  expand: string;
  collapse: string;
  loadError: string;
  unsafeUrl: string;
  retry: string;
  openImage: string;
}

const defaultGalleryLabels: AgentImageGalleryLabels = {
  gallery: "Image gallery",
  viewedImages: "Viewed {count} images",
  viewedSingleImage: "Viewed 1 image",
  expand: "Show images",
  collapse: "Hide images",
  loadError: "Failed to load image",
  unsafeUrl: "Blocked unsafe image URL",
  retry: "Retry",
  openImage: "Inspect image",
};

export interface AgentImageGalleryProps {
  images: readonly AgentGalleryImage[];
  layout?: "grid" | "filmstrip";
  columns?: 1 | 2 | 3;
  collapsible?: boolean;
  defaultExpanded?: boolean;
  title?: string;
  onSelect?: (image: AgentGalleryImage, index: number) => void;
  renderActions?: (image: AgentGalleryImage) => ReactNode;
  labels?: Partial<AgentImageGalleryLabels>;
  className?: string;
}

interface ImageLoadState {
  failed: boolean;
  attempt: number;
}

/** Responsive grid or collapsible filmstrip gallery with safe URL checks and per-image retry. */
export function AgentImageGallery({
  images,
  layout = "grid",
  columns,
  collapsible = false,
  defaultExpanded = true,
  title,
  onSelect,
  renderActions,
  labels,
  className,
}: AgentImageGalleryProps) {
  const text = { ...defaultGalleryLabels, ...labels };
  const contentId = useId();
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [loadStates, setLoadStates] = useState<Record<string, ImageLoadState>>({});
  const triggerRefs = useRef(new Map<number, HTMLButtonElement | null>());

  if (!images.length) return null;

  const summaryTitle =
    title ??
    (images.length === 1
      ? text.viewedSingleImage
      : text.viewedImages.replace("{count}", String(images.length)));

  function markError(id: string) {
    setLoadStates((prev) => ({
      ...prev,
      [id]: { failed: true, attempt: prev[id]?.attempt ?? 0 },
    }));
  }

  function retryImage(id: string) {
    setLoadStates((prev) => ({
      ...prev,
      [id]: { failed: false, attempt: (prev[id]?.attempt ?? 0) + 1 },
    }));
  }

  function handleTileKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (layout !== "filmstrip") return;
    let targetIndex: number | undefined;
    if (event.key === "ArrowRight") targetIndex = (index + 1) % images.length;
    else if (event.key === "ArrowLeft") targetIndex = (index - 1 + images.length) % images.length;
    else if (event.key === "Home") targetIndex = 0;
    else if (event.key === "End") targetIndex = images.length - 1;
    if (targetIndex === undefined) return;
    event.preventDefault();
    triggerRefs.current.get(targetIndex)?.focus();
  }

  const showBody = !collapsible || expanded;

  return (
    <section
      className={["av-agent-gallery", className].filter(Boolean).join(" ")}
      data-layout={layout}
      data-columns={columns ? String(columns) : undefined}
      aria-label={title ?? text.gallery}
    >
      {collapsible ? (
        <button
          type="button"
          className="av-agent-gallery-toggle"
          aria-expanded={expanded}
          aria-controls={contentId}
          title={expanded ? text.collapse : text.expand}
          onClick={() => setExpanded((value) => !value)}
        >
          <span className="av-agent-gallery-toggle-title">{summaryTitle}</span>
          <span className="av-agent-gallery-count">{images.length}</span>
          <span className="av-agent-gallery-chevron" aria-hidden="true">
            {expanded ? "⌄" : "›"}
          </span>
        </button>
      ) : title ? (
        <div className="av-agent-gallery-header">
          <h4 className="av-agent-gallery-title">{title}</h4>
          <span className="av-agent-gallery-count">{images.length}</span>
        </div>
      ) : null}

      {showBody && (
        <div id={contentId} className="av-agent-gallery-items" role="list">
          {images.map((image, index) => {
            const safe = isSafeImageUrl(image.src);
            const state = loadStates[image.id];
            const failed = Boolean(state?.failed);
            const attempt = state?.attempt ?? 0;
            const actionsNode = renderActions?.(image);

            const imageEl = (
              <img
                key={`${image.id}:${attempt}`}
                className="av-agent-gallery-img"
                src={image.src}
                alt={image.alt}
                width={image.width}
                height={image.height}
                loading="lazy"
                onError={() => markError(image.id)}
              />
            );

            return (
              <figure key={image.id} className="av-agent-gallery-item" role="listitem">
                <div className="av-agent-gallery-media">
                  {!safe ? (
                    <div className="av-agent-gallery-fallback" role="alert">
                      <span>{text.unsafeUrl}</span>
                    </div>
                  ) : failed ? (
                    <div className="av-agent-gallery-fallback" role="alert">
                      <span>{text.loadError}</span>
                      <button
                        type="button"
                        className="av-agent-gallery-retry"
                        onClick={() => retryImage(image.id)}
                      >
                        {text.retry}
                      </button>
                    </div>
                  ) : onSelect ? (
                    <button
                      ref={(node) => {
                        if (node) triggerRefs.current.set(index, node);
                        else triggerRefs.current.delete(index);
                      }}
                      type="button"
                      className="av-agent-gallery-trigger"
                      aria-label={image.alt || `${text.openImage} ${index + 1}`}
                      onClick={() => onSelect(image, index)}
                      onKeyDown={(event) => handleTileKeyDown(event, index)}
                    >
                      {imageEl}
                    </button>
                  ) : (
                    <div className="av-agent-gallery-static">{imageEl}</div>
                  )}
                  {image.badge && <span className="av-agent-gallery-badge">{image.badge}</span>}
                </div>

                {(image.caption || image.meta || actionsNode) && (
                  <figcaption className="av-agent-gallery-caption">
                    <div className="av-agent-gallery-caption-text">
                      {image.caption && <span className="av-agent-gallery-caption-main">{image.caption}</span>}
                      {image.meta && <small className="av-agent-gallery-caption-meta">{image.meta}</small>}
                    </div>
                    {actionsNode && <div className="av-agent-gallery-actions">{actionsNode}</div>}
                  </figcaption>
                )}
              </figure>
            );
          })}
        </div>
      )}
    </section>
  );
}

export interface AgentLightboxLabels {
  dialog: string;
  close: string;
  previous: string;
  next: string;
  zoomFit: string;
  zoomActual: string;
  unsafeUrl: string;
  loadError: string;
}

const defaultLightboxLabels: AgentLightboxLabels = {
  dialog: "Image preview",
  close: "Close",
  previous: "Previous image",
  next: "Next image",
  zoomFit: "Fit",
  zoomActual: "1:1",
  unsafeUrl: "Blocked unsafe image URL",
  loadError: "Failed to load image",
};

export interface AgentLightboxProps {
  images: readonly AgentGalleryImage[];
  activeIndex: number | null;
  onClose: () => void;
  onChangeIndex?: (index: number) => void;
  renderActions?: (image: AgentGalleryImage) => ReactNode;
  labels?: Partial<AgentLightboxLabels>;
  className?: string;
}

/** Fullscreen modal image inspector integrated with `AgentOverlayProvider` occlusion tracking. */
export function AgentLightbox({
  images,
  activeIndex,
  onClose,
  onChangeIndex,
  renderActions,
  labels,
  className,
}: AgentLightboxProps) {
  const text = { ...defaultLightboxLabels, ...labels };
  const isOpen = activeIndex !== null && activeIndex >= 0 && activeIndex < images.length;
  const activeImage = isOpen ? images[activeIndex] : undefined;

  useOverlayOcclusion(isOpen);

  const [zoomMode, setZoomMode] = useState<"fit" | "actual">("fit");
  const [imgError, setImgError] = useState(false);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    setZoomMode("fit");
    setImgError(false);
  }, [activeIndex, activeImage?.src]);

  useEffect(() => {
    if (!isOpen) return;
    previousFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialogRef.current?.focus();
    return () => {
      previousFocusRef.current?.focus?.();
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || activeIndex === null) return;
    const currentIndex = activeIndex;

    function handleKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT")
      ) {
        return;
      }
      if (event.key === "ArrowLeft" && images.length > 1 && onChangeIndex) {
        event.preventDefault();
        onChangeIndex((currentIndex - 1 + images.length) % images.length);
      } else if (event.key === "ArrowRight" && images.length > 1 && onChangeIndex) {
        event.preventDefault();
        onChangeIndex((currentIndex + 1) % images.length);
      } else if (event.key === "0") {
        event.preventDefault();
        setZoomMode("fit");
      } else if (event.key === "1") {
        event.preventDefault();
        setZoomMode("actual");
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, activeIndex, images.length, onClose, onChangeIndex]);

  if (!isOpen || !activeImage || activeIndex === null) return null;

  const safe = isSafeImageUrl(activeImage.src);
  const canNavigate = images.length > 1 && Boolean(onChangeIndex);
  const dims =
    activeImage.width && activeImage.height ? `${activeImage.width} × ${activeImage.height}` : undefined;

  return (
    <div
      ref={dialogRef}
      className={["av-agent-lightbox", className].filter(Boolean).join(" ")}
      role="dialog"
      aria-modal="true"
      aria-label={activeImage.alt || text.dialog}
      data-zoom={zoomMode}
      tabIndex={-1}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <header className="av-agent-lightbox-bar">
        <span className="av-agent-lightbox-counter" aria-live="polite">
          {activeIndex + 1} / {images.length}
        </span>

        <div className="av-agent-lightbox-controls">
          <div className="av-agent-segmented" role="group" aria-label={text.dialog}>
            <button
              type="button"
              aria-pressed={zoomMode === "fit"}
              onClick={() => setZoomMode("fit")}
            >
              {text.zoomFit}
            </button>
            <button
              type="button"
              aria-pressed={zoomMode === "actual"}
              onClick={() => setZoomMode("actual")}
            >
              {text.zoomActual}
            </button>
          </div>

          {renderActions?.(activeImage)}

          <button
            type="button"
            className="av-agent-lightbox-close"
            aria-label={text.close}
            title={text.close}
            onClick={onClose}
          >
            <span aria-hidden="true">×</span>
          </button>
        </div>
      </header>

      <div className="av-agent-lightbox-stage">
        {canNavigate && (
          <button
            type="button"
            className="av-agent-lightbox-nav av-agent-lightbox-prev"
            aria-label={text.previous}
            title={text.previous}
            onClick={() => onChangeIndex?.((activeIndex - 1 + images.length) % images.length)}
          >
            <span aria-hidden="true">‹</span>
          </button>
        )}

        <div className="av-agent-lightbox-viewport">
          {!safe ? (
            <p className="av-agent-lightbox-error" role="alert">{text.unsafeUrl}</p>
          ) : imgError ? (
            <p className="av-agent-lightbox-error" role="alert">{text.loadError}</p>
          ) : (
            <img
              className="av-agent-lightbox-img"
              src={activeImage.src}
              alt={activeImage.alt}
              width={activeImage.width}
              height={activeImage.height}
              onError={() => setImgError(true)}
            />
          )}
        </div>

        {canNavigate && (
          <button
            type="button"
            className="av-agent-lightbox-nav av-agent-lightbox-next"
            aria-label={text.next}
            title={text.next}
            onClick={() => onChangeIndex?.((activeIndex + 1) % images.length)}
          >
            <span aria-hidden="true">›</span>
          </button>
        )}
      </div>

      {(activeImage.caption || activeImage.meta || dims || activeImage.badge) && (
        <footer className="av-agent-lightbox-footer">
          <div className="av-agent-lightbox-caption-group">
            {activeImage.caption && <span className="av-agent-lightbox-caption">{activeImage.caption}</span>}
            {activeImage.meta && <small className="av-agent-lightbox-meta">{activeImage.meta}</small>}
          </div>
          <div className="av-agent-lightbox-badges">
            {activeImage.badge && <span className="av-agent-target-badge">{activeImage.badge}</span>}
            {dims && <span className="av-agent-lightbox-dims">{dims}</span>}
          </div>
        </footer>
      )}
    </div>
  );
}

export interface AgentViewportCompareLabels {
  slider: string;
  unsafeUrl: string;
}

const defaultCompareLabels: AgentViewportCompareLabels = {
  slider: "Before and after comparison position",
  unsafeUrl: "Blocked unsafe image URL",
};

export interface AgentViewportCompareProps {
  beforeSrc: string;
  afterSrc: string;
  beforeLabel?: string;
  afterLabel?: string;
  beforeAlt?: string;
  afterAlt?: string;
  position?: number;
  defaultPosition?: number;
  onPositionChange?: (pos: number) => void;
  aspectRatio?: string;
  actions?: ReactNode;
  labels?: Partial<AgentViewportCompareLabels>;
  className?: string;
}

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 50;
  return Math.max(0, Math.min(100, value));
}

/** A/B wipe comparison slider for before/after renders, lookdev passes, and UI captures. */
export function AgentViewportCompare({
  beforeSrc,
  afterSrc,
  beforeLabel = "Before",
  afterLabel = "After",
  beforeAlt,
  afterAlt,
  position,
  defaultPosition = 50,
  onPositionChange,
  aspectRatio,
  actions,
  labels,
  className,
}: AgentViewportCompareProps) {
  const text = { ...defaultCompareLabels, ...labels };
  const isControlled = position !== undefined;
  const [internalPos, setInternalPos] = useState<number>(() => clampPercent(defaultPosition));
  const [dragging, setDragging] = useState(false);
  const stageRef = useRef<HTMLDivElement | null>(null);

  const currentPos = clampPercent(isControlled ? position : internalPos);
  const roundedPos = Math.round(currentPos);
  const safeBefore = isSafeImageUrl(beforeSrc);
  const safeAfter = isSafeImageUrl(afterSrc);

  function updatePosition(next: number) {
    const clamped = clampPercent(next);
    if (!isControlled) setInternalPos(clamped);
    onPositionChange?.(clamped);
  }

  function updateFromClientX(clientX: number) {
    const stage = stageRef.current;
    if (!stage) return;
    const rect = stage.getBoundingClientRect();
    if (rect.width <= 0) return;
    updatePosition(((clientX - rect.left) / rect.width) * 100);
  }

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.target instanceof HTMLInputElement) return;
    setDragging(true);
    try {
      event.currentTarget.setPointerCapture?.(event.pointerId);
    } catch {
      // Ignore environments without pointer capture.
    }
    updateFromClientX(event.clientX);
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!dragging) return;
    updateFromClientX(event.clientX);
  }

  function handlePointerEnd() {
    if (dragging) setDragging(false);
  }

  const stageStyle: CSSProperties = {
    ...(aspectRatio ? { aspectRatio } : {}),
    ["--av-compare-pos" as string]: `${currentPos}%`,
  };

  return (
    <section
      className={["av-agent-compare", className].filter(Boolean).join(" ")}
      data-dragging={dragging ? "true" : "false"}
      aria-label={text.slider}
    >
      <div
        ref={stageRef}
        className="av-agent-compare-stage"
        style={stageStyle}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
      >
        {!safeBefore || !safeAfter ? (
          <p className="av-agent-gallery-fallback" role="alert">{text.unsafeUrl}</p>
        ) : (
          <>
            <img
              className="av-agent-compare-img av-agent-compare-after"
              src={afterSrc}
              alt={afterAlt ?? afterLabel}
              draggable={false}
            />
            <div
              className="av-agent-compare-before-clip"
              style={{ clipPath: `inset(0 ${100 - currentPos}% 0 0)` }}
            >
              <img
                className="av-agent-compare-img av-agent-compare-before"
                src={beforeSrc}
                alt={beforeAlt ?? beforeLabel}
                draggable={false}
              />
            </div>

            {beforeLabel && (
              <span className="av-agent-compare-tag av-agent-compare-tag-before">{beforeLabel}</span>
            )}
            {afterLabel && (
              <span className="av-agent-compare-tag av-agent-compare-tag-after">{afterLabel}</span>
            )}

            <div
              className="av-agent-compare-divider"
              style={{ left: `${currentPos}%` }}
              aria-hidden="true"
            >
              <span className="av-agent-compare-handle">↔</span>
            </div>
          </>
        )}
      </div>

      <div className="av-agent-compare-bar">
        <input
          type="range"
          className="av-agent-compare-range"
          min={0}
          max={100}
          step={1}
          value={roundedPos}
          aria-label={text.slider}
          aria-valuetext={`${roundedPos}%`}
          onChange={(event) => updatePosition(Number(event.target.value))}
        />
        <span className="av-agent-compare-readout" aria-hidden="true">{roundedPos}%</span>
        {actions && <div className="av-agent-compare-actions">{actions}</div>}
      </div>
    </section>
  );
}
