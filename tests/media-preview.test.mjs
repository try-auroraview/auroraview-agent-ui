import assert from "node:assert/strict";
import { test } from "node:test";
import React, { act } from "react";
import { mount, window } from "./dom.mjs";
import {
  AgentGeneratedImageCard,
  AgentMediaPreview,
  AgentMediaPreviewGuard,
  AgentOverlayProvider,
  MEDIA_PREVIEW_MAX_ZOOM,
  MediaPreviewGuard,
  formatMediaTimestamp,
  isSafeMediaUrl,
  mediaFrameNumber,
  resolveSourceFrameRate,
} from "../dist/index.js";

const IMAGE_SRC = "/fixtures/beauty-pass.png";
const VIDEO_SRC = "blob:http://localhost/fixture-video";

function fireMediaEvent(element, type) {
  act(() => {
    element.dispatchEvent(new window.Event(type, { bubbles: true }));
  });
}

function setVideoTime(video, value) {
  act(() => {
    Object.defineProperty(video, "duration", { configurable: true, value: 5 });
    Object.defineProperty(video, "currentTime", { configurable: true, writable: true, value });
    video.dispatchEvent(new window.Event("timeupdate", { bubbles: true }));
  });
}

function setInputValue(element, value) {
  act(() => {
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set.call(element, String(value));
    element.dispatchEvent(new window.Event("input", { bubbles: true }));
    element.dispatchEvent(new window.Event("change", { bubbles: true }));
  });
}

function clickByAction(container, action) {
  const button = container.querySelector(`[data-action="${action}"]`);
  assert.ok(button, `Expected [data-action="${action}"]`);
  act(() => button.click());
  return button;
}

test("isSafeMediaUrl and formatMediaTimestamp enforce safe sources and real timestamps", () => {
  assert.equal(isSafeMediaUrl(IMAGE_SRC), true);
  assert.equal(isSafeMediaUrl("https://example.test/a.png"), true);
  assert.equal(isSafeMediaUrl("/assets/render.webp"), true);
  assert.equal(isSafeMediaUrl(VIDEO_SRC), true);
  assert.equal(isSafeMediaUrl("javascript:alert(1)"), false);
  assert.equal(isSafeMediaUrl("file:///C:/secret.png"), false);
  assert.equal(isSafeMediaUrl("data:text/html,<script>"), false);
  assert.equal(isSafeMediaUrl("data:video/mp4;base64,AAAA"), true);
  assert.equal(isSafeMediaUrl("//evil.test/x.png"), false);
  assert.equal(isSafeMediaUrl(""), false);
  assert.equal(formatMediaTimestamp(0), "0:00");
  assert.equal(formatMediaTimestamp(65.9), "1:05");
  assert.equal(formatMediaTimestamp(3661), "1:01:01");
  assert.equal(formatMediaTimestamp(Number.NaN), "0:00");
});

test("AgentMediaPreview handles empty, unsafe URL, image load/error/retry, zoom and source switching", async () => {
  const opened = [];
  const copied = [];
  const lightbox = [];

  const { container, render } = mount(AgentMediaPreview, {
    sources: [],
    onOpenExternal: (source) => opened.push(source.id),
    onCopy: async (source) => copied.push(source.id),
    onOpenLightbox: (source) => lightbox.push(source.id),
  });
  assert.equal(container.querySelector('[data-load-state="empty"]') !== null, true);
  assert.match(container.querySelector(".av-agent-media-preview-empty").textContent, /No media/);

  const sources = [
    { id: "render-1", kind: "image", src: IMAGE_SRC, alt: "First render", caption: "Beauty pass" },
    { id: "render-2", kind: "image", src: "javascript:alert(1)", alt: "Unsafe" },
    { id: "render-3", kind: "image", src: "/fixtures/broken.png", alt: "Broken render" },
  ];
  render({
    sources,
    onOpenExternal: (source) => opened.push(source.id),
    onCopy: async (source) => copied.push(source.id),
    onOpenLightbox: (source) => lightbox.push(source.id),
  });
  assert.equal(container.querySelector('[data-kind="image"]') !== null, true);
  assert.equal(container.querySelector(".av-agent-media-preview-toolbar") !== null, true);
  assert.match(container.querySelector(".av-agent-media-preview-title").textContent, /Beauty pass/);

  const img = container.querySelector("img.av-agent-media-preview-content");
  assert.ok(img);
  assert.equal(img.getAttribute("alt"), "First render");
  fireMediaEvent(img, "error");
  assert.equal(container.querySelector('[data-load-state="error"]') !== null, true);
  assert.match(container.querySelector('[role="alert"]').textContent, /Failed to load media/);
  clickByAction(container, "retry");
  assert.equal(container.querySelector('[data-load-state="loading"]') !== null, true);
  const retriedImg = container.querySelector("img.av-agent-media-preview-content");
  fireMediaEvent(retriedImg, "error");
  assert.equal(container.querySelector('[data-load-state="error"]') !== null, true);
  clickByAction(container, "retry");
  fireMediaEvent(container.querySelector("img.av-agent-media-preview-content"), "load");
  assert.equal(container.querySelector('[data-load-state="ready"]') !== null, true);

  clickByAction(container, "zoom-in");
  assert.equal(container.querySelector("img").style.transform, "scale(1.25)");
  clickByAction(container, "zoom-reset");
  assert.equal(container.querySelector("img").style.transform, "scale(1)");
  clickByAction(container, "zoom-out");
  assert.equal(container.querySelector("img").style.transform, "scale(0.75)");

  clickByAction(container, "next");
  assert.equal(container.querySelector('[data-load-state="error"]') !== null, true);
  assert.match(container.querySelector('[role="alert"]').textContent, /Blocked unsafe media URL/);

  clickByAction(container, "next");
  assert.ok(container.querySelector("img"));
  fireMediaEvent(container.querySelector("img"), "error");
  assert.match(container.querySelector('[role="alert"]').textContent, /Failed to load media/);

  clickByAction(container, "next");
  assert.equal(container.querySelector("img").getAttribute("alt"), "First render");

  clickByAction(container, "open-external");
  clickByAction(container, "copy");
  await act(async () => {});
  clickByAction(container, "open-lightbox");
  assert.deepEqual(opened, ["render-1"]);
  assert.deepEqual(copied, ["render-1"]);
  assert.deepEqual(lightbox, ["render-1"]);

  render({ sources: [sources[0]], renderActions: () => React.createElement("button", { type: "button", "data-action": "host-action" }, "Host") });
  assert.equal(container.querySelector('[data-action="host-action"]') !== null, true);
  assert.equal(container.querySelector('[data-action="next"]'), null);
  assert.equal(container.querySelector('[data-action="copy"]'), null);
});

test("AgentMediaPreview reports real video timestamps and uses source FPS only when provided", async () => {
  const { container, render } = mount(AgentMediaPreview, {
    sources: [{ id: "clip", kind: "video", src: VIDEO_SRC, alt: "Turntable", fps: 24 }],
  });

  let video = container.querySelector("video");
  assert.ok(video);
  assert.equal(container.querySelector('[data-fps="24"]') !== null, true);
  assert.match(container.querySelector(".av-agent-media-fps").textContent, /24 FPS \(source\)/);

  Object.defineProperty(video, "duration", { configurable: true, value: 5 });
  Object.defineProperty(video, "seekable", { configurable: true, value: { length: 1, start: () => 0, end: () => 5 } });
  fireMediaEvent(video, "loadedmetadata");
  setVideoTime(video, 1.1);
  assert.match(container.querySelector(".av-agent-media-time").textContent, /0:01 \/ 0:05/);
  assert.equal(container.querySelector(".av-agent-media-frame-number").textContent.trim(), "27");
  clickByAction(container, "frame-next");
  assert.ok(video.currentTime > 1.1);
  assert.ok(video.currentTime < 1.2);
  clickByAction(container, "frame-prev");
  assert.ok(Math.abs(video.currentTime - 1.1) < 0.001);

  const scrubber = container.querySelector(".av-agent-media-scrubber");
  setInputValue(scrubber, 2);
  assert.match(container.querySelector(".av-agent-media-time").textContent, /0:02 \/ 0:05/);

  clickByAction(container, "play-pause");
  fireMediaEvent(video, "play");
  assert.equal(container.querySelector("[data-action=play-pause]").textContent.trim(), "Pause");
  clickByAction(container, "mute-toggle");
  assert.equal(video.muted, true);
  assert.equal(container.querySelector("[data-action=mute-toggle]").textContent.trim(), "Unmute");
  clickByAction(container, "mute-toggle");

  render({ sources: [{ id: "clip-variable", kind: "video", src: VIDEO_SRC }] });
  video = container.querySelector("video");
  assert.equal(container.querySelector('[data-fps]'), null);
  assert.equal(container.querySelector('[data-action="frame-next"]'), null);
  assert.match(container.querySelector(".av-agent-media-fps-unavailable").textContent, /not provided/);
  assert.equal(container.querySelector(".av-agent-media-time").textContent.trim(), "0:00 / 0:00");
});

test("AgentGeneratedImageCard models generating/ready/failed without fabricated progress or default provider", async () => {
  const events = [];
  const { container, render } = mount(AgentGeneratedImageCard, {
    status: "generating",
    title: "Maya lookdev render",
    prompt: "Brushed titanium drone",
    progress: undefined,
    onRetry: () => events.push("retry"),
  });

  assert.equal(container.querySelector('[data-status="generating"]') !== null, true);
  // Unknown progress renders an indeterminate progressbar with no valuenow/percentage.
  const bar = container.querySelector('[role="progressbar"]');
  assert.ok(bar);
  assert.equal(bar.hasAttribute("aria-valuenow"), false);
  assert.equal(container.querySelector(".av-ui-progress-pct"), null);
  assert.match(container.querySelector(".av-agent-generated-image-header").textContent, /Generating…/);
  assert.equal(container.querySelector(".av-agent-generated-image-provider"), null);
  assert.equal(container.querySelector(".av-agent-generated-image-img"), null);
  assert.ok(container.querySelector('[aria-label="Generating…"]'));

  render({ status: "generating", progress: 42.8 });
  assert.equal(container.querySelector('[role="progressbar"]').getAttribute("aria-valuenow"), "43");
  assert.match(container.querySelector(".av-ui-progress-pct").textContent, /43%/);

  render({ status: "failed", errorMessage: "Renderer crashed", onRetry: () => events.push("retry") });
  assert.equal(container.querySelector('[data-status="failed"]') !== null, true);
  assert.match(container.querySelector('[role="alert"]').textContent, /Renderer crashed/);
  assert.equal(container.querySelector('[role="progressbar"]'), null);
  assert.equal(container.querySelector(".av-agent-generated-image-img"), null);
  clickByAction(container, "retry");
  assert.deepEqual(events, ["retry"]);

  render({
    status: "ready",
    title: "Final render",
    providerLabel: "Image host (host-supplied)",
    imageUrl: IMAGE_SRC,
    imageAlt: "Drone rear angle",
    onOpen: () => events.push("open"),
    onCopy: async () => events.push("copy"),
    onOpenLightbox: () => events.push("lightbox"),
    renderActions: (status) => React.createElement("button", { type: "button", "data-action": "send-dcc" }, `Send (${status})`),
  });
  assert.equal(container.querySelector('[data-status="ready"]') !== null, true);
  assert.equal(container.querySelector('[role="progressbar"]'), null);
  assert.equal(container.querySelector(".av-agent-generated-image-img").getAttribute("alt"), "Drone rear angle");
  assert.match(container.querySelector(".av-agent-generated-image-provider").textContent, /Image host \(host-supplied\)/);
  fireMediaEvent(container.querySelector(".av-agent-generated-image-img"), "load");
  clickByAction(container, "open");
  clickByAction(container, "copy");
  await act(async () => {});
  clickByAction(container, "lightbox");
  clickByAction(container, "send-dcc");
  assert.deepEqual(events, ["retry", "open", "copy", "lightbox"]);
  assert.equal(clickByAction(container, "copy").textContent.trim(), "Copied");

  render({ status: "ready", imageUrl: "javascript:alert(1)" });
  assert.match(container.querySelector('[role="alert"]').textContent, /Blocked unsafe image URL/);
  assert.equal(container.querySelector(".av-agent-generated-image-img"), null);
  assert.equal(MEDIA_PREVIEW_MAX_ZOOM, 4);
});

test("media frame helpers report exact 60 CFR frames and reject unknown or variable rates", () => {
  assert.equal(resolveSourceFrameRate(60), 60);
  assert.equal(resolveSourceFrameRate(0), undefined);
  assert.equal(resolveSourceFrameRate(Number.NaN), undefined);
  assert.equal(resolveSourceFrameRate("60"), undefined);
  assert.equal(mediaFrameNumber(0, 60), 1);
  assert.equal(mediaFrameNumber(0.5, 60), 31);
  assert.equal(mediaFrameNumber(1 / 60, 60), 2);
  assert.equal(mediaFrameNumber(1.5, 60), 91);
  assert.equal(mediaFrameNumber(0.5, undefined), undefined);
  assert.equal(mediaFrameNumber(-1, 60), undefined);
});

test("AgentMediaPreview retains stable artifact identity across URL refresh and reorder", () => {
  const sources = [
    { id: "artifact-A", kind: "image", src: "/signed/A?v=1", alt: "A" },
    { id: "artifact-B", kind: "image", src: "/signed/B?v=1", alt: "B" },
  ];
  const { container, render } = mount(AgentMediaPreview, { sources });
  const firstImg = container.querySelector("img.av-agent-media-preview-content");
  assert.equal(firstImg.getAttribute("src"), "/signed/A?v=1");
  assert.equal(container.querySelector(".av-agent-media-preview-viewport").dataset.sourceId, "artifact-A");

  // Refresh the URL of the same artifact: exact URL changes and error state resets.
  render({
    sources: [
      { id: "artifact-A", kind: "image", src: "/signed/A?v=2", alt: "A" },
      { id: "artifact-B", kind: "image", src: "/signed/B?v=1", alt: "B" },
    ],
  });
  const refreshedImg = container.querySelector("img.av-agent-media-preview-content");
  assert.equal(refreshedImg.getAttribute("src"), "/signed/A?v=2");

  // Uncontrolled selection follows stable artifact ID across reorder.
  const reordered = [sources[1], { id: "artifact-A", kind: "image", src: "/signed/A?v=2", alt: "A" }];
  render({ sources: reordered });
  assert.equal(container.querySelector("img.av-agent-media-preview-content").getAttribute("src"), "/signed/A?v=2");
  assert.equal(container.querySelector(".av-agent-media-preview-viewport").dataset.sourceId, "artifact-A");
  assert.equal(container.querySelector('[data-load-state="error"]'), null);

  // Error on refreshed signed URL is cleared when the host publishes a new URL for the same ID.
  fireMediaEvent(container.querySelector("img"), "error");
  assert.equal(container.querySelector('[data-load-state="error"]') !== null, true);
  render({
    sources: [sources[1], { id: "artifact-A", kind: "image", src: "/signed/A?v=3", alt: "A" }],
  });
  assert.equal(container.querySelector(".av-agent-media-preview-viewport").dataset.sourceId, "artifact-A");
  assert.equal(container.querySelector('[data-load-state="error"]'), null);
  assert.equal(container.querySelector("img").getAttribute("src"), "/signed/A?v=3");
});

test("AgentMediaPreview reserves an overlay guard, delegates retry/seek, and reports unavailable seeks", () => {
  const occlusions = [];
  const retries = [];
  const seeks = [];
  const Guard = () => React.createElement("span", { "data-testid": "preview-guard" }, "Guard");
  const source = { id: "clip-60", kind: "video", src: "/signed/clip.mp4?token=abc", fps: 60 };

  const HostStage = ({ onSeek }) => React.createElement(
    AgentOverlayProvider,
    { onOcclusionChange: (occluded, count) => occlusions.push([occluded, count]) },
    React.createElement(MediaPreviewGuard.Provider, { value: Guard },
      React.createElement(AgentMediaPreview, {
        sources: [source],
        guard: AgentMediaPreviewGuard,
        onRetry: (item) => { retries.push(item.src); return false; },
        onSeek: (item, seconds) => seeks.push([item.id, seconds]) || true,
        ...(onSeek ? { onSeek } : {}),
      }),
    ),
  );
  const { container, render } = mount(HostStage, {
    onSeek: (item, seconds) => { seeks.push([item.id, seconds]); return true; },
  });
  assert.equal(container.querySelector('[data-testid="preview-guard"]'), null, "Explicit guard overrides context guard");
  assert.equal(container.querySelector(".av-agent-media-preview-guard-anchor"), null);
  assert.deepEqual(occlusions.at(-1), [true, 1]);

  const video = container.querySelector("video");
  Object.defineProperty(video, "duration", { configurable: true, value: 2 });
  fireMediaEvent(video, "loadedmetadata");
  setVideoTime(video, 0.5);
  assert.equal(container.querySelector(".av-agent-media-frame-number").textContent.trim(), "31");
  Object.defineProperty(video, "seekable", { configurable: true, value: { length: 1, start: () => 0, end: () => 2 } });
  fireMediaEvent(video, "loadedmetadata");
  clickByAction(container, "frame-next");
  assert.deepEqual(seeks.at(-1), ["clip-60", 31 / 60]);
  assert.equal(container.querySelector(".av-agent-media-frame-number").textContent.trim(), "32");
  assert.equal(container.querySelector("video").getAttribute("src"), "/signed/clip.mp4?token=abc");

  // Host declines seeking: report unavailable, never fabricate a frame or timestamp.
  render({ onSeek: (item, seconds) => { seeks.push([item.id, seconds]); return false; } });
  const blockedVideo = container.querySelector("video");
  assert.ok(blockedVideo, "Expected video source to stay mounted");
  Object.defineProperty(blockedVideo, "duration", { configurable: true, value: 2 });
  Object.defineProperty(blockedVideo, "seekable", { configurable: true, value: { length: 1, start: () => 0, end: () => 2 } });
  fireMediaEvent(blockedVideo, "loadedmetadata");
  assert.ok(container.querySelector('[data-action="frame-next"]'), "Expected frame controls for known FPS");
  clickByAction(container, "frame-next");
  assert.ok(container.querySelector(".av-agent-media-seek-unavailable"), "Expected seek-unavailable notice");
  assert.match(container.querySelector(".av-agent-media-seek-unavailable").textContent, /not supported/);
  assert.equal(container.querySelector(".av-agent-media-time").textContent.trim(), "0:00 / 0:02");

  fireMediaEvent(container.querySelector("video"), "error");
  clickByAction(container, "retry");
  assert.deepEqual(retries, ["/signed/clip.mp4?token=abc"]);
  assert.equal(container.querySelector("video").getAttribute("src"), "/signed/clip.mp4?token=abc");
});

test("AgentMediaPreview distinguishes frame controls, exposes copy failure, and disables frame-next at last frame", async () => {
  const source = { id: "clip-60", kind: "video", src: VIDEO_SRC, fps: 60 };
  const { container, render } = mount(AgentMediaPreview, {
    sources: [{ id: "copy-fail", kind: "image", src: IMAGE_SRC, alt: "Copy test" }],
    onCopy: async () => { throw new Error("denied"); },
  });
  clickByAction(container, "copy");
  await act(async () => {});
  assert.equal(clickByAction(container, "copy").textContent.trim(), "Copy failed");

  render({ sources: [source] });
  const video = container.querySelector("video");
  Object.defineProperty(video, "duration", { configurable: true, value: 2 });
  Object.defineProperty(video, "seekable", { configurable: true, value: { length: 1, start: () => 0, end: () => 2 } });
  fireMediaEvent(video, "loadedmetadata");
  setVideoTime(video, 1.99);
  const prev = container.querySelector('[data-action="frame-prev"]');
  const next = container.querySelector('[data-action="frame-next"]');
  assert.notEqual(prev.getAttribute("aria-label"), next.getAttribute("aria-label"));
  assert.equal(next.disabled, true);
  assert.equal(prev.disabled, false);
});
