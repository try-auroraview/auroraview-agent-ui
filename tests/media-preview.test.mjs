import assert from "node:assert/strict";
import { test } from "node:test";
import React, { act } from "react";
import { mount, window } from "./dom.mjs";
import {
  AgentGeneratedImageCard,
  AgentMediaPreview,
  MEDIA_PREVIEW_MAX_ZOOM,
  formatMediaTimestamp,
  isSafeMediaUrl,
} from "../dist/media-preview.js";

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
  const actions = [];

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
  assert.deepEqual(actions, []);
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
