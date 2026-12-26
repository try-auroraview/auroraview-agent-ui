"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode, type WheelEvent } from "react";
import { AgentDccIcon, AgentToolIcon } from "./icons.js";
import {
  AGENT_MONITOR_WALL_PRESETS,
  AGENT_VIEWPORT_MAX_ZOOM,
  AGENT_VIEWPORT_MIN_ZOOM,
  clientPointToImageNormalized,
  computeWheelZoom,
  formatChannelNumber,
  normalizeRegion,
  resolveMonitorGridLayout,
  type AgentMonitorGridCell,
  type AgentViewportGridPreset,
  type AgentViewportNormalizedRegion,
} from "./live-viewport-model.js";

export * from "./live-viewport-model.js";
export * from "./remote-display.js";

export type AgentViewportSourceKind = "local" | "remote" | "virtual";
export type AgentViewportFpsPreset = 24 | 30 | 60;

export interface AgentViewportChannel {
  id: string;
  dccApp: string;
  label: string;
  source?: AgentViewportSourceKind;
  online: boolean;
  headless?: boolean;
  scene?: string;
  pid?: number;
  parentPid?: number;
  port?: string | number;
  endpointUrl?: string;
  frameUrl?: string;
  fps?: number;
  latencyMs?: number;
  agentActive?: boolean;
  agentLabel?: string;
}

export interface AgentLiveViewportWallProps {
  channels: readonly AgentViewportChannel[];
  preset?: AgentViewportGridPreset;
  onPresetChange?: (preset: AgentViewportGridPreset) => void;
  sourceMode?: AgentViewportSourceKind;
  onSourceModeChange?: (mode: AgentViewportSourceKind) => void;
  focusedChannelId?: string | null;
  onFocusChannel?: (channelId: string) => void;
  fps?: AgentViewportFpsPreset;
  onFpsChange?: (fps: AgentViewportFpsPreset) => void;
  streaming?: boolean;
  onStreamingChange?: (streaming: boolean) => void;
  /** Custom media renderer (e.g. host WebRTC `<video>`, MJPEG stream, or WebGL `<canvas>`). */
  renderChannelMedia?: (channel: AgentViewportChannel, context: { focused: boolean; dense: boolean }) => ReactNode;
  onCaptureChannel?: (channel: AgentViewportChannel) => void;
  onSnipRegion?: (channel: AgentViewportChannel, region: AgentViewportNormalizedRegion) => void;
  onCaptureWall?: (visibleChannels: readonly AgentViewportChannel[], preset: AgentViewportGridPreset) => void;
  onJumpToParent?: (parentPid: number) => void;
  /** Optional remote/virtual display view rendered when `sourceMode === "virtual"`. */
  virtualDisplay?: ReactNode;
  className?: string;
}

interface ViewportTileProps {
  cell: AgentMonitorGridCell;
  channel?: AgentViewportChannel;
  allChannels: readonly AgentViewportChannel[];
  dense: boolean;
  focused: boolean;
  streaming: boolean;
  renderChannelMedia?: AgentLiveViewportWallProps["renderChannelMedia"];
  onAssignSlot: (slotIndex: number, channelId: string) => void;
  onFocusSingle: (channelId: string) => void;
  onCapture?: (channel: AgentViewportChannel) => void;
  onJumpToParent?: (parentPid: number) => void;
}

const ViewportWallTile = memo(function ViewportWallTile({
  cell, channel, allChannels, dense, focused, streaming, renderChannelMedia,
  onAssignSlot, onFocusSingle, onCapture, onJumpToParent,
}: ViewportTileProps) {
  const chLabel = formatChannelNumber(cell.slotIndex);
  const gridStyle = {
    gridColumn: `${cell.colStart} / span ${cell.colSpan}`,
    gridRow: `${cell.rowStart} / span ${cell.rowSpan}`,
  };

  return <article
    className="av-agent-vp-tile"
    style={gridStyle}
    data-slot={cell.slotIndex}
    data-hero={cell.hero ? "true" : "false"}
    data-focused={focused ? "true" : "false"}
    data-online={channel?.online ? "true" : "false"}
    data-dense={dense ? "true" : "false"}
    onDoubleClick={() => { if (channel) onFocusSingle(channel.id); }}>
    <header className="av-agent-vp-tile-head">
      <span className="av-agent-vp-dot" data-live={Boolean(channel?.online && streaming)} aria-hidden="true" />
      <span className="av-agent-vp-ch">{chLabel}</span>
      {channel && <AgentDccIcon app={channel.dccApp} size={dense ? 13 : 15} decorative />}
      <select
        className="av-agent-vp-select"
        aria-label={`Assign ${chLabel}`}
        value={channel?.id ?? ""}
        onChange={(event) => onAssignSlot(cell.slotIndex, event.target.value)}>
        <option value="">Standby</option>
        {allChannels.map((item) => (
          <option key={item.id} value={item.id}>{item.label}</option>
        ))}
      </select>
      {channel?.source === "remote" && !dense && <span className="av-agent-vp-pill">Remote</span>}
      {channel?.agentActive && !dense && <span className="av-agent-vp-pill" data-tone="active">{channel.agentLabel ?? "Agent"}</span>}
      {channel && (
        <div className="av-agent-vp-tile-actions">
          {onCapture && !dense && (
            <button type="button" className="av-agent-vp-icon-btn" title="Capture frame" aria-label={`Capture ${channel.label}`}
              onClick={() => onCapture(channel)}>
              <AgentToolIcon name="snapshot-camera" size={12} decorative />
            </button>
          )}
          <button type="button" className="av-agent-vp-icon-btn" title="Focus single screen" aria-label={`Focus ${channel.label}`}
            onClick={() => onFocusSingle(channel.id)}>
            <AgentToolIcon name="fit-view" size={12} decorative />
          </button>
        </div>
      )}
    </header>
    <div className="av-agent-vp-tile-body">
      {!channel ? (
        <div className="av-agent-vp-standby">
          <span className="av-agent-vp-reticle" aria-hidden="true" />
          <strong>{chLabel} · NO SIGNAL</strong>
          {!dense && <span>Assign any local or remote DCC stream</span>}
        </div>
      ) : channel.headless ? (
        <div className="av-agent-vp-headless">
          <AgentDccIcon app={channel.dccApp} size={dense ? 18 : 24} decorative />
          <strong>{channel.label}</strong>
          {!dense && (
            <span className="av-agent-vp-meta">
              {channel.pid ? `PID ${channel.pid}` : "Worker"}
              {channel.port ? ` · :${channel.port}` : ""}
              {channel.scene ? ` · ${channel.scene}` : ""}
            </span>
          )}
          {!dense && channel.parentPid && onJumpToParent && (
            <button type="button" className="av-agent-vp-btn" onClick={() => onJumpToParent(channel.parentPid!)}>
              Parent GUI #{channel.parentPid}
            </button>
          )}
        </div>
      ) : renderChannelMedia ? (
        renderChannelMedia(channel, { focused, dense })
      ) : channel.frameUrl ? (
        <img className="av-agent-vp-img" src={channel.frameUrl} alt={channel.label} draggable={false} />
      ) : (
        <div className="av-agent-vp-standby">
          <AgentDccIcon app={channel.dccApp} size={dense ? 20 : 28} decorative />
          <strong>{channel.label}</strong>
          {!dense && <span>{channel.scene ?? (streaming ? "Awaiting live frame…" : "Stream paused")}</span>}
        </div>
      )}
    </div>
  </article>;
});

/**
 * Unified host-independent Live DCC Viewport & Multi-Screen Monitor Wall.
 * Supports Local / Remote / Virtual display modes, Auto & 1/2/4/5/6/7/8/16/24-screen presets,
 * wheel zoom + drag pan, and pointer-driven region snip.
 */
export function AgentLiveViewportWall({
  channels,
  preset: controlledPreset,
  onPresetChange,
  sourceMode: controlledSource,
  onSourceModeChange,
  focusedChannelId: controlledFocus,
  onFocusChannel,
  fps: controlledFps,
  onFpsChange,
  streaming: controlledStreaming,
  onStreamingChange,
  renderChannelMedia,
  onCaptureChannel,
  onSnipRegion,
  onCaptureWall,
  onJumpToParent,
  virtualDisplay,
  className,
}: AgentLiveViewportWallProps) {
  const [innerPreset, setInnerPreset] = useState<AgentViewportGridPreset>(4);
  const [innerSource, setInnerSource] = useState<AgentViewportSourceKind>("remote");
  const [innerFocus, setInnerFocus] = useState<string | null>(channels[0]?.id ?? null);
  const [innerFps, setInnerFps] = useState<AgentViewportFpsPreset>(30);
  const [innerStreaming, setInnerStreaming] = useState(true);
  const [slotMap, setSlotMap] = useState<Record<number, string>>({});
  const [stageSize, setStageSize] = useState({ width: 1280, height: 720 });
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [snipActive, setSnipActive] = useState(false);
  const [snipRegion, setSnipRegion] = useState<AgentViewportNormalizedRegion | null>(null);

  const stageRef = useRef<HTMLDivElement>(null);
  const dragOriginRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const snipStartRef = useRef<{ nx: number; ny: number } | null>(null);

  const preset = controlledPreset ?? innerPreset;
  const sourceMode = controlledSource ?? innerSource;
  const fps = controlledFps ?? innerFps;
  const streaming = controlledStreaming ?? innerStreaming;
  const focusedId = controlledFocus ?? innerFocus ?? channels[0]?.id ?? null;

  const setPreset = (next: AgentViewportGridPreset) => {
    setInnerPreset(next);
    onPresetChange?.(next);
    setSnipActive(false);
    setSnipRegion(null);
  };
  const setSource = (next: AgentViewportSourceKind) => {
    setInnerSource(next);
    onSourceModeChange?.(next);
  };
  const setStreaming = (next: boolean) => {
    setInnerStreaming(next);
    onStreamingChange?.(next);
  };
  const setFps = (next: AgentViewportFpsPreset) => {
    setInnerFps(next);
    onFpsChange?.(next);
  };

  useEffect(() => {
    const node = stageRef.current;
    if (!node || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => {
      const w = Math.round(entry.contentRect.width);
      const h = Math.round(entry.contentRect.height);
      if (w > 0 && h > 0) setStageSize((prev) => (prev.width === w && prev.height === h ? prev : { width: w, height: h }));
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const filteredChannels = useMemo(() => {
    if (sourceMode === "virtual") return channels;
    const matched = channels.filter((c) => !c.source || c.source === sourceMode);
    return matched.length > 0 ? matched : channels;
  }, [channels, sourceMode]);

  const layout = useMemo(
    () => resolveMonitorGridLayout(preset, filteredChannels.filter((c) => c.online).length || filteredChannels.length, stageSize.width, stageSize.height),
    [preset, filteredChannels, stageSize.width, stageSize.height],
  );

  const slotChannels = useMemo(() => {
    return layout.cells.map((cell) => {
      const assigned = slotMap[cell.slotIndex];
      if (assigned === "") return undefined;
      if (assigned) return channels.find((c) => c.id === assigned);
      return filteredChannels[cell.slotIndex];
    });
  }, [layout.cells, slotMap, channels, filteredChannels]);

  const focusedChannel = useMemo(
    () => channels.find((c) => c.id === focusedId) ?? slotChannels[0] ?? channels[0],
    [channels, focusedId, slotChannels],
  );

  const handleAssignSlot = useCallback((slotIndex: number, channelId: string) => {
    setSlotMap((prev) => ({ ...prev, [slotIndex]: channelId }));
  }, []);

  const handleFocusSingle = useCallback((channelId: string) => {
    setInnerFocus(channelId);
    onFocusChannel?.(channelId);
    setPreset(1);
  }, [onFocusChannel]);

  const handleWheel = (event: WheelEvent<HTMLDivElement>) => {
    if (layout.slotCount !== 1 || snipActive) return;
    event.preventDefault();
    setZoom((prev) => computeWheelZoom(prev, event.deltaY));
  };

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (layout.slotCount !== 1 || event.button !== 0) return;
    const node = stageRef.current;
    if (!node) return;
    node.setPointerCapture?.(event.pointerId);
    if (snipActive) {
      const pt = clientPointToImageNormalized(event.clientX, event.clientY, node.getBoundingClientRect());
      if (pt) {
        snipStartRef.current = pt;
        setSnipRegion({ x1: pt.nx, y1: pt.ny, x2: pt.nx, y2: pt.ny });
      }
      return;
    }
    if (zoom > 1) {
      dragOriginRef.current = { x: event.clientX, y: event.clientY, panX: pan.x, panY: pan.y };
    }
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if ((event.buttons & 1) === 0) return;
    const node = stageRef.current;
    if (!node) return;
    if (snipActive && snipStartRef.current) {
      const pt = clientPointToImageNormalized(event.clientX, event.clientY, node.getBoundingClientRect());
      if (pt) {
        setSnipRegion(normalizeRegion({ x1: snipStartRef.current.nx, y1: snipStartRef.current.ny, x2: pt.nx, y2: pt.ny }));
      }
      return;
    }
    if (dragOriginRef.current) {
      setPan({
        x: dragOriginRef.current.panX + (event.clientX - dragOriginRef.current.x),
        y: dragOriginRef.current.panY + (event.clientY - dragOriginRef.current.y),
      });
    }
  };

  const handlePointerUp = (event: PointerEvent<HTMLDivElement>) => {
    stageRef.current?.releasePointerCapture?.(event.pointerId);
    dragOriginRef.current = null;
    snipStartRef.current = null;
  };

  const activeMeta = AGENT_MONITOR_WALL_PRESETS.find((item) => item.preset === preset);
  const dense = layout.slotCount >= 8;

  return <section className={["av-agent-vp-wall", className].filter(Boolean).join(" ")}
    data-slots={layout.slotCount} data-source={sourceMode} aria-label="Live DCC viewport wall">
    <header className="av-agent-vp-bar">
      <div className="av-agent-vp-group" role="group" aria-label="Viewport source">
        {(["remote", "local", "virtual"] as const).map((mode) => (
          <button key={mode} type="button" className="av-agent-vp-seg"
            aria-pressed={sourceMode === mode} onClick={() => setSource(mode)}>
            {mode === "remote" ? "Remote DCC" : mode === "local" ? "Local" : "Virtual"}
          </button>
        ))}
      </div>

      {sourceMode !== "virtual" && (
        <div className="av-agent-vp-presets" role="group" aria-label="Monitor wall split presets">
          {AGENT_MONITOR_WALL_PRESETS.map((item) => (
            <button key={String(item.preset)} type="button" className="av-agent-vp-preset"
              data-preset={String(item.preset)} aria-pressed={preset === item.preset}
              title={`${item.label} (${item.layoutBadge}) — ${item.description}`}
              onClick={() => setPreset(item.preset)}>
              {item.shortLabel}
            </button>
          ))}
        </div>
      )}

      {sourceMode !== "virtual" && (
        <div className="av-agent-vp-tools">
          <span className="av-agent-vp-badge" data-testid="vp-layout-badge">
            {activeMeta?.layoutBadge ?? `${layout.cols}×${layout.rows}`} · {layout.slotCount} CH · {Math.min(fps, layout.maxFps)}fps
          </span>
          <button type="button" className="av-agent-vp-btn" aria-pressed={streaming}
            onClick={() => setStreaming(!streaming)} title={streaming ? "Pause stream" : "Resume stream"}>
            <AgentToolIcon name={streaming ? "pause-stream" : "play-stream"} size={13} decorative />
            <span>{streaming ? "Live" : "Paused"}</span>
          </button>
          <select className="av-agent-vp-fps" aria-label="Target FPS" value={fps}
            onChange={(event) => setFps(Number(event.target.value) as AgentViewportFpsPreset)}>
            <option value={24}>24 fps</option>
            <option value={30}>30 fps</option>
            <option value={60}>60 fps</option>
          </select>
          {layout.slotCount === 1 && (
            <>
              <button type="button" className="av-agent-vp-btn" aria-pressed={snipActive}
                onClick={() => { setSnipActive((v) => !v); setSnipRegion(null); }}>
                <AgentToolIcon name="snip-region" size={13} decorative />
                <span>Snip</span>
              </button>
              <button type="button" className="av-agent-vp-btn"
                onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); }} title="Reset zoom">
                {Math.round(zoom * 100)}%
              </button>
            </>
          )}
          {onCaptureWall && layout.slotCount > 1 && (
            <button type="button" className="av-agent-vp-btn"
              onClick={() => onCaptureWall(slotChannels.filter((c): c is AgentViewportChannel => Boolean(c)), preset)}>
              <AgentToolIcon name="snapshot-camera" size={13} decorative />
              <span>Wall</span>
            </button>
          )}
        </div>
      )}
    </header>

    {sourceMode === "virtual" && virtualDisplay ? (
      <div className="av-agent-vp-virtual-slot">{virtualDisplay}</div>
    ) : layout.slotCount === 1 && focusedChannel ? (
      <div ref={stageRef} className="av-agent-vp-single" data-snip={snipActive ? "true" : "false"}
        onWheel={handleWheel} onPointerDown={handlePointerDown} onPointerMove={handlePointerMove} onPointerUp={handlePointerUp}>
        <div className="av-agent-vp-single-stage"
          style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` }}>
          {renderChannelMedia ? (
            renderChannelMedia(focusedChannel, { focused: true, dense: false })
          ) : focusedChannel.frameUrl ? (
            <img className="av-agent-vp-img" src={focusedChannel.frameUrl} alt={focusedChannel.label} draggable={false} />
          ) : (
            <div className="av-agent-vp-standby">
              <AgentDccIcon app={focusedChannel.dccApp} size={32} decorative />
              <strong>{focusedChannel.label}</strong>
              <span>{focusedChannel.scene ?? "Connected live viewport"}</span>
            </div>
          )}
        </div>
        {snipActive && snipRegion && (
          <div className="av-agent-vp-snip-box" style={{
            left: `${snipRegion.x1 * 100}%`, top: `${snipRegion.y1 * 100}%`,
            width: `${(snipRegion.x2 - snipRegion.x1) * 100}%`, height: `${(snipRegion.y2 - snipRegion.y1) * 100}%`,
          }}>
            <div className="av-agent-vp-snip-actions">
              <button type="button" className="av-agent-vp-btn" data-primary="true"
                onClick={() => { onSnipRegion?.(focusedChannel, snipRegion); setSnipActive(false); setSnipRegion(null); }}>
                Capture region
              </button>
              <button type="button" className="av-agent-vp-btn" onClick={() => { setSnipActive(false); setSnipRegion(null); }}>
                Cancel
              </button>
            </div>
          </div>
        )}
        <div className="av-agent-vp-single-hud">
          <AgentDccIcon app={focusedChannel.dccApp} size={15} decorative />
          <strong>{focusedChannel.label}</strong>
          {focusedChannel.scene && <span>{focusedChannel.scene}</span>}
          <button type="button" className="av-agent-vp-icon-btn" aria-label="Zoom out"
            onClick={() => setZoom((z) => Math.max(AGENT_VIEWPORT_MIN_ZOOM, Number((z - 0.25).toFixed(2))))}>
            <AgentToolIcon name="zoom-out" size={12} decorative />
          </button>
          <button type="button" className="av-agent-vp-icon-btn" aria-label="Zoom in"
            onClick={() => setZoom((z) => Math.min(AGENT_VIEWPORT_MAX_ZOOM, Number((z + 0.25).toFixed(2))))}>
            <AgentToolIcon name="zoom-in" size={12} decorative />
          </button>
          {onCaptureChannel && (
            <button type="button" className="av-agent-vp-btn" onClick={() => onCaptureChannel(focusedChannel)}>
              <AgentToolIcon name="snapshot-camera" size={12} decorative />
              <span>Snapshot</span>
            </button>
          )}
        </div>
      </div>
    ) : (
      <div ref={stageRef} className="av-agent-vp-grid"
        style={{ gridTemplateColumns: layout.templateColumns, gridTemplateRows: layout.templateRows }}>
        {layout.cells.map((cell, index) => (
          <ViewportWallTile
            key={cell.slotIndex}
            cell={cell}
            channel={slotChannels[index]}
            allChannels={channels}
            dense={dense}
            focused={slotChannels[index]?.id === focusedId}
            streaming={streaming}
            renderChannelMedia={renderChannelMedia}
            onAssignSlot={handleAssignSlot}
            onFocusSingle={handleFocusSingle}
            onCapture={onCaptureChannel}
            onJumpToParent={onJumpToParent}
          />
        ))}
      </div>
    )}
  </section>;
}
