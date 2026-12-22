/** Shared frame contract: only an explicitly declared constant FPS yields frame numbers. */
export interface MediaFrameReport {
  time: number;
  frame?: number;
  fps?: number;
}

/** Resolves a declared constant frame rate; unknown or variable-rate sources return undefined. */
export function resolveSourceFrameRate(fps: unknown): number | undefined {
  return typeof fps === "number" && Number.isFinite(fps) && fps > 0 ? fps : undefined;
}

/** Computes a 1-based frame number from a media timestamp and a constant FPS. */
export function mediaFrameNumber(seconds: number, fps: number | undefined): number | undefined {
  const rate = resolveSourceFrameRate(fps);
  if (rate === undefined || !Number.isFinite(seconds) || seconds < 0) return undefined;
  return Math.floor(seconds * rate + 1e-6) + 1;
}

/** Reports frame number only when the source declares a trusted constant rate. */
export function mediaFrameAt(seconds: number, fps: unknown): MediaFrameReport {
  const time = Number.isFinite(seconds) && seconds >= 0 ? seconds : 0;
  const rate = resolveSourceFrameRate(fps);
  return rate === undefined
    ? { time }
    : { time, fps: rate, frame: mediaFrameNumber(time, rate) };
}
