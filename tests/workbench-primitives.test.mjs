import assert from "node:assert/strict";
import { test } from "node:test";
import React, { act, useState } from "react";
import { input, mount, window } from "./dom.mjs";
import { AgentOverlayProvider } from "../dist/overlay-context.js";
import { AgentSessionList } from "../dist/session-list.js";
import { AgentPreviewTabs } from "../dist/preview-tabs.js";
import { AgentArtifactSurface, isAllowedArtifactUrl } from "../dist/artifact-surface.js";
import {
  AgentImageGallery,
  AgentLightbox,
  AgentViewportCompare,
  isSafeImageUrl,
} from "../dist/media-gallery.js";
import {
  AgentDocumentPatchCard,
  AgentHostContextBar,
  AgentNumberScrubber,
  AgentSceneOutliner,
  AgentSlideOutlineCard,
  AgentVectorInput,
} from "../dist/dcc-primitives.js";

function pressKey(target, key, opts = {}) {
  act(() => {
    target.dispatchEvent(new window.KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...opts }));
  });
}

function selectValue(selectEl, value) {
  act(() => {
    selectEl.value = value;
    selectEl.dispatchEvent(new window.Event("change", { bubbles: true }));
  });
}

/* -------------------------------------------------------------------------- */
/* AgentSessionList                                                           */
/* -------------------------------------------------------------------------- */

test("AgentSessionList filters, orders pinned first, and fires select/create/pin/delete/contextmenu", () => {
  const events = [];
  const items = [
    { id: "s1", title: "Lighting Rig", subtitle: "Maya 2025", group: "Today", status: "running", unreadCount: 3 },
    { id: "s2", title: "Lookdev Pass", subtitle: "USD Stage", group: "Yesterday", pinned: true, status: "attention" },
    { id: "s3", title: "Render Crash", badge: "Arnold", group: "Yesterday", status: "failed" },
  ];

  const { container } = mount(AgentSessionList, {
    items,
    selectedId: "s1",
    onSelect: (id) => events.push(["select", id]),
    onCreate: () => events.push(["create"]),
    onPin: (id, pinned) => events.push(["pin", id, pinned]),
    onDelete: (id) => events.push(["delete", id]),
    onContextMenu: (item, coords) => events.push(["context", item.id, coords]),
  });

  const rows = [...container.querySelectorAll(".av-agent-session-row")];
  assert.deepEqual(
    rows.map((row) => row.dataset.sessionId),
    ["s2", "s1", "s3"],
    "pinned item must appear first in the pinned group",
  );
  assert.equal(container.querySelector(".av-agent-session-unread").textContent, "3");

  act(() => container.querySelector(".av-agent-session-create").click());
  act(() => container.querySelector('[data-session-id="s3"] .av-agent-session-button').click());
  act(() => container.querySelector('[aria-label="Pin conversation Lighting Rig"]').click());
  act(() => container.querySelector('[aria-label="Delete conversation Render Crash"]').click());

  act(() => {
    const row = container.querySelector('[data-session-id="s2"]');
    const evt = new window.MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 120, clientY: 240 });
    row.dispatchEvent(evt);
    assert.equal(evt.defaultPrevented, true);
  });

  assert.deepEqual(events, [
    ["create"],
    ["select", "s3"],
    ["pin", "s1", true],
    ["delete", "s3"],
    ["context", "s2", { x: 120, y: 240 }],
  ]);

  const search = container.querySelector('input[type="search"]');
  input(search, "arnold");
  assert.deepEqual(
    [...container.querySelectorAll(".av-agent-session-row")].map((row) => row.dataset.sessionId),
    ["s3"],
  );

  input(search, "nonexistent");
  assert.equal(container.querySelector('[role="status"]').textContent, "No matching conversations");
});

test("AgentSessionList compact rail mode hides search and renders compact indicators", () => {
  const { container } = mount(AgentSessionList, {
    items: [
      { id: "c1", title: "Camera Layout", status: "running", unreadCount: 120 },
    ],
    compact: true,
    onSelect: () => {},
    onCreate: () => {},
  });

  assert.equal(container.querySelector("aside").dataset.compact, "true");
  assert.equal(container.querySelector('input[type="search"]'), null);
  assert.equal(container.querySelector(".av-agent-session-monogram").textContent, "CL");
  assert.equal(container.querySelector(".av-agent-session-unread-compact").textContent, "99+");
});

/* -------------------------------------------------------------------------- */
/* AgentPreviewTabs                                                           */
/* -------------------------------------------------------------------------- */

test("AgentPreviewTabs supports keyboard navigation, close callback, and keepMounted", () => {
  const closed = [];
  const selectedLog = [];
  const tabs = [
    { id: "viewport", label: "Viewport", dirty: true, closable: true, content: React.createElement("div", { "data-panel": "viewport" }, "3D View") },
    { id: "disabled", label: "Locked", disabled: true, content: React.createElement("div", null, "Locked") },
    { id: "html", label: "HTML", badge: "v2", closable: true, content: React.createElement("div", { "data-panel": "html" }, "Preview") },
    { id: "logs", label: "Logs", content: React.createElement("div", { "data-panel": "logs" }, "Output") },
  ];

  const { container, render } = mount(AgentPreviewTabs, {
    tabs,
    defaultActiveId: "viewport",
    onSelect: (id) => selectedLog.push(id),
    onClose: (id) => closed.push(id),
  });

  // keepMounted defaults to true: inactive panels stay mounted but hidden
  assert.equal(container.querySelectorAll('[role="tabpanel"]').length, 4);
  assert.equal(container.querySelector('[data-panel="viewport"]').closest('[role="tabpanel"]').hidden, false);
  assert.equal(container.querySelector('[data-panel="html"]').closest('[role="tabpanel"]').hidden, true);
  assert.ok(container.querySelector(".av-agent-preview-tab-dirty"));

  const tabButtons = [...container.querySelectorAll('[role="tab"]')];
  pressKey(tabButtons[0], "ArrowRight");
  // Skips disabled tab index 1 -> activates "html" (index 2)
  assert.equal(tabButtons[2].getAttribute("aria-selected"), "true");
  assert.equal(document.activeElement, tabButtons[2]);

  pressKey(tabButtons[2], "End");
  assert.equal(tabButtons[3].getAttribute("aria-selected"), "true");

  pressKey(tabButtons[3], "Home");
  assert.equal(tabButtons[0].getAttribute("aria-selected"), "true");

  assert.deepEqual(selectedLog, ["html", "logs", "viewport"]);

  act(() => container.querySelector('[aria-label="Close tab HTML"]').click());
  assert.deepEqual(closed, ["html"]);

  // keepMounted={false} unmounts inactive panels
  render({ tabs, activeId: "logs", keepMounted: false });
  assert.equal(container.querySelectorAll('[role="tabpanel"]').length, 1);
  assert.ok(container.querySelector('[data-panel="logs"]'));
});

/* -------------------------------------------------------------------------- */
/* AgentArtifactSurface                                                       */
/* -------------------------------------------------------------------------- */

test("AgentArtifactSurface renders sandboxed srcDoc, toggles Preview/Source, switches version, and sends feedback", () => {
  const versionChanges = [];
  const feedbacks = [];
  const htmlDoc = "<h1>Render Stats</h1>";

  const { container } = mount(AgentArtifactSurface, {
    title: "Render Report",
    reviewStatus: "changes_requested",
    html: htmlDoc,
    versions: [
      { id: "v1", label: "v1" },
      { id: "v2", label: "v2" },
    ],
    activeVersionId: "v1",
    onSelectVersion: (id) => versionChanges.push(id),
    onSendFeedback: (msg) => feedbacks.push(msg),
  });

  const iframe = container.querySelector("iframe");
  assert.ok(iframe);
  assert.equal(iframe.getAttribute("srcdoc"), htmlDoc);
  assert.equal(iframe.getAttribute("sandbox"), "allow-scripts");
  assert.equal(container.querySelector('[role="status"]').dataset.reviewStatus, "changes_requested");

  // Toggle to Source view
  const sourceBtn = [...container.querySelectorAll(".av-agent-segmented button")].find((b) => b.textContent === "Source");
  act(() => sourceBtn.click());
  assert.equal(container.querySelector("iframe"), null);
  assert.equal(container.querySelector(".av-agent-artifact-source code").textContent, htmlDoc);

  // Switch version
  const select = container.querySelector("select.av-agent-artifact-version");
  selectValue(select, "v2");
  assert.deepEqual(versionChanges, ["v2"]);

  // Submit inline feedback
  act(() => container.querySelector(".av-agent-artifact-feedback-toggle").click());
  const feedbackInput = container.querySelector(".av-agent-artifact-feedback-input");
  input(feedbackInput, "Increase contrast on chart labels");
  act(() => {
    container.querySelector(".av-agent-artifact-feedback").dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
  });
  assert.deepEqual(feedbacks, ["Increase contrast on chart labels"]);
});

test("AgentArtifactSurface enforces strict allowedOrigins and blocks unlisted or script URLs", () => {
  assert.equal(isAllowedArtifactUrl("https://preview.local/a", ["https://preview.local"]), true);
  assert.equal(isAllowedArtifactUrl("https://evil.example/a", ["https://preview.local"]), false);
  assert.equal(isAllowedArtifactUrl("javascript:alert(1)", ["https://preview.local"]), false);
  assert.equal(isAllowedArtifactUrl("https://preview.local/a", []), false);

  const actions = [];
  const { container, render } = mount(AgentArtifactSurface, {
    title: "Remote Preview",
    srcUrl: "https://untrusted.example/page",
    allowedOrigins: ["https://trusted.example"],
    onCopyLink: (url) => actions.push(["copy", url]),
    onOpenExternal: (url) => actions.push(["open", url]),
  });

  assert.equal(container.querySelector("iframe"), null);
  assert.ok(container.querySelector('[role="alert"]'));
  assert.equal(container.querySelectorAll("button").length, 0);

  // Block javascript: URL
  render({
    title: "Bad Scheme",
    srcUrl: "javascript:alert(1)",
    allowedOrigins: ["https://trusted.example"],
  });
  assert.equal(container.querySelector("iframe"), null);
  assert.ok(container.querySelector('[role="alert"]'));

  // Allow explicitly listed origin
  render({
    title: "Trusted Preview",
    srcUrl: "https://trusted.example/report/42",
    allowedOrigins: ["https://trusted.example"],
    onCopyLink: (url) => actions.push(["copy", url]),
    onOpenExternal: (url) => actions.push(["open", url]),
  });
  const frame = container.querySelector("iframe");
  assert.ok(frame);
  assert.equal(frame.getAttribute("src"), "https://trusted.example/report/42");
  for (const btn of container.querySelectorAll("button")) act(() => btn.click());
  assert.deepEqual(actions, [
    ["copy", "https://trusted.example/report/42"],
    ["open", "https://trusted.example/report/42"],
  ]);
});

/* -------------------------------------------------------------------------- */
/* AgentImageGallery, AgentLightbox, AgentViewportCompare                     */
/* -------------------------------------------------------------------------- */

test("isSafeImageUrl allows safe schemes and blocks script URLs", () => {
  assert.equal(isSafeImageUrl("https://example.com/a.png"), true);
  assert.equal(isSafeImageUrl("http://localhost:8080/b.jpg"), true);
  assert.equal(isSafeImageUrl("blob:https://example.com/123"), true);
  assert.equal(isSafeImageUrl("data:image/png;base64,AAAA"), true);
  assert.equal(isSafeImageUrl("/renders/frame_01.png"), true);
  assert.equal(isSafeImageUrl("renders/frame_01.png"), true);
  assert.equal(isSafeImageUrl("javascript:alert(1)"), false);
  assert.equal(isSafeImageUrl("  java\tscript:alert(1)"), false);
  assert.equal(isSafeImageUrl("vbscript:msgbox(1)"), false);
  assert.equal(isSafeImageUrl("data:text/html,<script>1</script>"), false);
  assert.equal(isSafeImageUrl("//evil.example/a.png"), false);
});

test("AgentImageGallery supports filmstrip collapse, keyboard navigation, selection, unsafe blocking, and retry", () => {
  const selected = [];
  const images = [
    { id: "img-1", src: "https://cdn.example/frame1.png", alt: "Frame 1", caption: "Beauty Pass" },
    { id: "img-2", src: "https://cdn.example/frame2.png", alt: "Frame 2", caption: "Wireframe Pass" },
    { id: "img-3", src: "javascript:alert(1)", alt: "Bad Image" },
  ];

  const { container } = mount(AgentImageGallery, {
    images,
    layout: "filmstrip",
    collapsible: true,
    onSelect: (img, idx) => selected.push([img.id, idx]),
  });

  const toggle = container.querySelector(".av-agent-gallery-toggle");
  assert.match(toggle.textContent, /Viewed 3 images/);
  assert.equal(container.querySelectorAll("img").length, 2);
  assert.equal(container.querySelectorAll('[role="alert"]').length, 1);

  // Filmstrip keyboard ArrowRight moves focus to second trigger
  const triggers = [...container.querySelectorAll(".av-agent-gallery-trigger")];
  triggers[0].focus();
  pressKey(triggers[0], "ArrowRight");
  assert.equal(document.activeElement, triggers[1]);

  // Select safe image
  act(() => triggers[0].click());
  assert.deepEqual(selected, [["img-1", 0]]);

  // Simulate load error and retry
  act(() => {
    container.querySelector("img").dispatchEvent(new window.Event("error"));
  });
  const retryBtn = container.querySelector(".av-agent-gallery-retry");
  assert.ok(retryBtn);
  act(() => retryBtn.click());
  assert.equal(container.querySelectorAll("img").length, 2);

  // Collapse filmstrip
  act(() => toggle.click());
  assert.equal(toggle.getAttribute("aria-expanded"), "false");
  assert.equal(container.querySelector(".av-agent-gallery-items"), null);
});

test("AgentLightbox integrates overlay occlusion and handles keyboard navigation and zoom", () => {
  const occlusionLog = [];
  const images = [
    { id: "a", src: "https://cdn.example/a.png", alt: "Shot A", caption: "First shot", width: 1920, height: 1080 },
    { id: "b", src: "https://cdn.example/b.png", alt: "Shot B", caption: "Second shot", meta: "24 fps" },
  ];

  function LightboxStage() {
    const [activeIndex, setActiveIndex] = useState(0);
    return React.createElement(AgentLightbox, {
      images,
      activeIndex,
      onClose: () => setActiveIndex(null),
      onChangeIndex: setActiveIndex,
    });
  }

  function Harness() {
    return React.createElement(
      AgentOverlayProvider,
      { onOcclusionChange: (occluded, count) => occlusionLog.push([occluded, count]) },
      React.createElement(LightboxStage),
    );
  }

  const { container } = mount(Harness);
  assert.deepEqual(occlusionLog, [[true, 1]]);
  assert.equal(container.querySelector(".av-agent-lightbox-counter").textContent, "1 / 2");

  pressKey(window, "ArrowRight");
  assert.equal(container.querySelector(".av-agent-lightbox-counter").textContent, "2 / 2");
  assert.equal(container.querySelector(".av-agent-lightbox-caption").textContent, "Second shot");

  pressKey(window, "1");
  assert.equal(container.querySelector('[role="dialog"]').dataset.zoom, "actual");

  pressKey(window, "0");
  assert.equal(container.querySelector('[role="dialog"]').dataset.zoom, "fit");

  pressKey(window, "Escape");
  assert.equal(container.querySelector('[role="dialog"]'), null);
  assert.deepEqual(occlusionLog, [[true, 1], [false, 0]]);
});

test("AgentViewportCompare updates wipe position via accessible range slider and blocks unsafe URLs", () => {
  const positions = [];
  const { container, render } = mount(AgentViewportCompare, {
    beforeSrc: "/renders/before.png",
    afterSrc: "/renders/after.png",
    beforeLabel: "Clay",
    afterLabel: "Final",
    onPositionChange: (pos) => positions.push(pos),
  });

  const slider = container.querySelector('input[type="range"]');
  assert.equal(slider.value, "50");

  act(() => {
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set.call(slider, "75");
    slider.dispatchEvent(new window.Event("input", { bubbles: true }));
    slider.dispatchEvent(new window.Event("change", { bubbles: true }));
  });

  assert.equal(positions.at(-1), 75);
  assert.equal(container.querySelector(".av-agent-compare-readout").textContent, "75%");
  assert.equal(container.querySelector(".av-agent-compare-before-clip").style.clipPath, "inset(0 25% 0 0)");

  render({
    beforeSrc: "javascript:alert(1)",
    afterSrc: "/renders/after.png",
  });
  assert.equal(container.querySelectorAll("img").length, 0);
  assert.ok(container.querySelector('[role="alert"]'));
});

/* -------------------------------------------------------------------------- */
/* DCC & Office Primitives                                                    */
/* -------------------------------------------------------------------------- */

test("AgentNumberScrubber handles ArrowUp/ArrowDown, modifiers, and click-to-edit clamping", () => {
  const changes = [];
  function Harness() {
    const [value, setValue] = useState(10);
    return React.createElement(AgentNumberScrubber, {
      label: "FOV",
      value,
      min: 0,
      max: 100,
      step: 5,
      precision: 1,
      unit: "°",
      onChange: (next) => {
        changes.push(next);
        setValue(next);
      },
    });
  }

  const { container } = mount(Harness);
  const spin = container.querySelector('[role="spinbutton"]');
  assert.equal(spin.getAttribute("aria-valuenow"), "10");
  assert.equal(spin.getAttribute("aria-valuemin"), "0");
  assert.equal(spin.getAttribute("aria-valuemax"), "100");

  pressKey(spin, "ArrowUp");
  assert.equal(changes.at(-1), 15);

  pressKey(spin, "ArrowDown", { shiftKey: true });
  assert.equal(changes.at(-1), 14.5);

  pressKey(spin, "ArrowUp", { altKey: true });
  assert.equal(changes.at(-1), 64.5);

  // Click to edit exact value beyond max -> clamped to 100
  act(() => spin.click());
  const editInput = container.querySelector(".av-agent-scrubber-input");
  assert.ok(editInput);
  input(editInput, "250");
  pressKey(editInput, "Enter");
  assert.equal(changes.at(-1), 100);
  assert.equal(container.querySelector('[role="spinbutton"]').getAttribute("aria-valuenow"), "100");
});

test("AgentVectorInput updates individual vector axes cleanly", () => {
  const updates = [];
  const { container } = mount(AgentVectorInput, {
    label: "Translate",
    values: [1, 2, 3],
    step: 1,
    onChange: (next) => updates.push(next),
  });

  const spins = [...container.querySelectorAll('[role="spinbutton"]')];
  assert.equal(spins.length, 3);
  pressKey(spins[1], "ArrowUp");
  assert.deepEqual(updates, [[1, 3, 3]]);
});

test("AgentSceneOutliner supports expand/collapse, search, mention, selection, and visibility", () => {
  const actions = [];
  const nodes = [
    {
      id: "root",
      name: "CharacterRig",
      kind: "group",
      visible: true,
      children: [
        { id: "head", name: "Head_Mesh", kind: "mesh", visible: true },
        { id: "cam", name: "Hero_Cam", kind: "camera", visible: false, locked: true },
      ],
    },
  ];

  const { container } = mount(AgentSceneOutliner, {
    nodes,
    selectedId: "root",
    onSelect: (node) => actions.push(["select", node.id]),
    onMentionNode: (node) => actions.push(["mention", node.id]),
    onToggleVisibility: (node, vis) => actions.push(["vis", node.id, vis]),
  });

  assert.equal(container.querySelectorAll('[role="treeitem"]').length, 3);

  // Collapse root
  act(() => container.querySelector('[aria-label="Collapse CharacterRig"]').click());
  assert.equal(container.querySelectorAll('[role="treeitem"]').length, 1);

  // Search reveals matching child with its ancestor
  const search = container.querySelector('input[type="search"]');
  input(search, "camera");
  assert.deepEqual(
    [...container.querySelectorAll('[role="treeitem"]')].map((el) => el.dataset.nodeId),
    ["root", "cam"],
  );

  act(() => container.querySelector('[aria-label="Mention node Hero_Cam"]').click());
  act(() => container.querySelector('[aria-label="Show node Hero_Cam"]').click());
  act(() => container.querySelector('[data-node-id="cam"] .av-agent-outliner-select').click());

  assert.deepEqual(actions, [
    ["mention", "cam"],
    ["vis", "cam", true],
    ["select", "cam"],
  ]);
});

test("AgentSlideOutlineCard, AgentDocumentPatchCard, and AgentHostContextBar render and dispatch callbacks", () => {
  const slideClicks = [];
  const { container: slideBox } = mount(AgentSlideOutlineCard, {
    title: "Q4 Deck",
    activeSlideId: "sl-2",
    slides: [
      { id: "sl-1", number: 1, title: "Title Slide", status: "unchanged" },
      { id: "sl-2", number: 2, title: "Pipeline Metrics", status: "modified" },
      { id: "sl-3", number: 3, title: "Render Budget", status: "added" },
    ],
    onSelectSlide: (slide) => slideClicks.push(slide.id),
  });

  assert.equal(slideBox.querySelectorAll(".av-agent-slide-item").length, 3);
  assert.equal(slideBox.querySelector('[data-slide-id="sl-2"]').dataset.active, "true");
  act(() => slideBox.querySelector('[data-slide-id="sl-3"] button').click());
  assert.deepEqual(slideClicks, ["sl-3"]);

  const patchEvents = [];
  const { container: patchBox, render: rerenderPatch } = mount(AgentDocumentPatchCard, {
    targetLabel: "Section 2.1 — Render Spec",
    beforeText: "Samples: 64",
    afterText: "Samples: 128",
    status: "pending",
    onAccept: () => patchEvents.push("accept"),
    onReject: () => patchEvents.push("reject"),
  });

  act(() => patchBox.querySelector('[data-primary="true"]').click());
  act(() => patchBox.querySelector(".av-agent-doc-patch-btn:not([data-primary])").click());
  assert.deepEqual(patchEvents, ["accept", "reject"]);

  rerenderPatch({
    targetLabel: "Section 2.1 — Render Spec",
    beforeText: "Samples: 64",
    afterText: "Samples: 128",
    status: "accepted",
    onAccept: () => {},
    onReject: () => {},
  });
  assert.equal(patchBox.querySelectorAll("button").length, 0);
  assert.equal(patchBox.querySelector('[role="status"]').textContent, "Accepted");

  const hostActions = [];
  const { container: hostBox } = mount(AgentHostContextBar, {
    hostName: "Maya",
    hostBadge: "Maya 2025",
    summary: "hero_shot.ma",
    defaultOpen: true,
    items: [
      { label: "FPS", value: "24", monospace: true },
      { label: "Camera", value: "shotCamShape" },
    ],
    actions: React.createElement(
      "button",
      { type: "button", className: "test-refresh", onClick: () => hostActions.push("refresh") },
      "Refresh",
    ),
  });

  assert.equal(hostBox.querySelector("details").open, true);
  assert.equal(hostBox.querySelectorAll("dt").length, 2);
  assert.equal(hostBox.querySelectorAll("dd")[0].textContent, "24");
  act(() => hostBox.querySelector(".test-refresh").click());
  assert.deepEqual(hostActions, ["refresh"]);
});
