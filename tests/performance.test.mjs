import assert from "node:assert/strict";
import test from "node:test";
import React, { act, useRef } from "react";
import { mount } from "./dom.mjs";
import { splitMarkdownBlocks, useConversationScroll, useThrottledStreamingValue } from "../dist/performance.js";
import { AgentVirtualList } from "../dist/virtual-list.js";
import { AgentMarkdown } from "../dist/agent-markdown.js";

const settle = async (ms = 60) => {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
};

test("splitMarkdownBlocks never splits inside fenced code blocks", () => {
  const codeBlock = [
    "```ts",
    "const alpha = 1;",
    "",
    "const beta = 2;",
    "",
    "// " + "x".repeat(1800),
    "```",
  ].join("\n");
  const full = `${codeBlock}\n\nAfter fence paragraph.`;
  const result = splitMarkdownBlocks(full);
  assert.equal(result.settled.length, 1);
  assert.equal(result.settled[0], codeBlock);
  assert.equal(result.tail, "After fence paragraph.");

  // Unclosed streaming fence with blank lines stays intact in tail.
  const openFence = `${"Intro paragraph. ".repeat(120)}\n\n~~~\nfirst line\n\nsecond line`;
  const openResult = splitMarkdownBlocks(openFence);
  assert.equal(openResult.settled.length, 1);
  assert.ok(openResult.tail.startsWith("~~~\nfirst line\n\nsecond line"));
  assert.equal(openResult.settled.some((c) => c.includes("~~~")), false);
});

test("splitMarkdownBlocks bails safely on link reference and footnote definitions", () => {
  const withRef = `${"Paragraph content. ".repeat(120)}\n\nSee [docs][ref].\n\n[ref]: https://example.com`;
  assert.deepEqual(splitMarkdownBlocks(withRef), { settled: [], tail: withRef });

  const withFootnote = `${"Paragraph content. ".repeat(120)}\n\nClaim[^1].\n\n[^1]: Source note.`;
  assert.deepEqual(splitMarkdownBlocks(withFootnote), { settled: [], tail: withFootnote });
});

test("splitMarkdownBlocks preserves prefix settled chunks as tail grows", () => {
  const makePara = (index) => `Paragraph ${index}: ` + "word ".repeat(90);
  const p1 = makePara(1);
  const p2 = makePara(2);
  const p3 = makePara(3);
  const p4 = makePara(4);
  const p5 = makePara(5);
  const p6 = makePara(6);
  const p7 = makePara(7);
  const p8 = makePara(8);

  const stage1 = [p1, p2, p3, p4, "partial tail"].join("\n\n");
  const split1 = splitMarkdownBlocks(stage1);
  assert.ok(split1.settled.length >= 1, "expected at least one settled chunk once >1600 chars completed");
  assert.equal(split1.tail.endsWith("partial tail"), true);

  const stage2 = [p1, p2, p3, p4, p5, p6, p7, p8, "new tail"].join("\n\n");
  const split2 = splitMarkdownBlocks(stage2);
  assert.ok(split2.settled.length > split1.settled.length, "expected additional settled chunks as stream grows");
  assert.deepEqual(split2.settled.slice(0, split1.settled.length), split1.settled);
  assert.equal(split2.tail.endsWith("new tail"), true);
});

test("useThrottledStreamingValue snaps synchronously when streaming=false and throttles when streaming=true", async () => {
  function Probe({ value, streaming }) {
    const out = useThrottledStreamingValue(value, streaming);
    return React.createElement("div", { "data-testid": "out" }, out);
  }

  const { container, render } = mount(Probe, { value: "start", streaming: true });
  assert.equal(container.textContent, "start");

  // Rapid streaming updates stay throttled on the synchronous render pass.
  render({ value: "start-1", streaming: true });
  render({ value: "start-12", streaming: true });
  render({ value: "start-123", streaming: true });
  assert.equal(container.textContent, "start");

  // After the <2KB 32ms throttle window, the latest value flushes cleanly.
  await settle(60);
  assert.equal(container.textContent, "start-123");

  // Flipping streaming to false snaps synchronously with zero delay.
  render({ value: "final-complete", streaming: false });
  assert.equal(container.textContent, "final-complete");
});

test("useConversationScroll preserves turn anchor offset across prepends and tracks pinned state", () => {
  let api = null;
  function Scroller({ turns }) {
    const scrollRef = useRef(null);
    const contentRef = useRef(null);
    api = useConversationScroll(scrollRef, contentRef, { thresholdPx: 88 });
    return React.createElement(
      "div",
      { ref: scrollRef, "data-testid": "scroller" },
      React.createElement(
        "div",
        { ref: contentRef },
        turns.map((id) => React.createElement("div", { key: id, "data-turn-anchor": id }, id)),
      ),
    );
  }

  const { container, render } = mount(Scroller, { turns: ["t3", "t4"] });
  const scroller = container.querySelector('[data-testid="scroller"]');
  let virtualScrollHeight = 500;
  let virtualTop = 400;
  Object.defineProperty(scroller, "clientHeight", { configurable: true, value: 100 });
  Object.defineProperty(scroller, "scrollHeight", { configurable: true, get: () => virtualScrollHeight });
  Object.defineProperty(scroller, "scrollTop", {
    configurable: true,
    get: () => virtualTop,
    set: (v) => { virtualTop = v; },
  });

  // Scroll up past threshold -> pinned becomes false.
  act(() => {
    virtualTop = 120;
    scroller.dispatchEvent(new window.Event("scroll"));
  });
  assert.equal(api.pinned, false);

  // Record anchor before prepending older turns, then simulate taller content.
  act(() => {
    api.beforePrepend();
    virtualScrollHeight = 900;
    render({ turns: ["t1", "t2", "t3", "t4"] });
  });
  assert.equal(virtualTop, 520);

  act(() => api.scrollToBottom());
  assert.equal(virtualTop, 800);
  assert.equal(api.pinned, true);
});

test("AgentVirtualList mounts only visible slice for 2,000 items and updates on scroll", () => {
  const items = Array.from({ length: 2000 }, (_, i) => ({ id: `row-${i}`, label: `Item ${i}` }));
  const { container } = mount(AgentVirtualList, {
    items,
    itemHeight: 32,
    height: 320,
    overscan: 5,
    ariaLabel: "History items",
    getKey: (item) => item.id,
    renderItem: (item) => React.createElement("span", null, item.label),
  });

  const root = container.querySelector(".av-agent-virtual-list");
  assert.ok(root);
  assert.equal(root.getAttribute("aria-label"), "History items");

  const spacer = container.querySelector(".av-agent-virtual-list-spacer");
  assert.equal(spacer.style.height, "64000px");

  const initialRows = container.querySelectorAll(".av-agent-virtual-list-item");
  assert.ok(initialRows.length > 0 && initialRows.length < 35, `expected <35 mounted rows, got ${initialRows.length}`);
  assert.equal(initialRows[0].dataset.index, "0");
  assert.equal(container.querySelector(".av-agent-virtual-list-window").style.transform, "translateY(0px)");

  // Scroll to middle of the 2,000-item list.
  act(() => {
    Object.defineProperty(root, "scrollTop", { configurable: true, writable: true, value: 32000 });
    root.dispatchEvent(new window.Event("scroll"));
  });

  const scrolledRows = container.querySelectorAll(".av-agent-virtual-list-item");
  assert.ok(scrolledRows.length > 0 && scrolledRows.length < 35, `expected <35 mounted rows after scroll, got ${scrolledRows.length}`);
  const firstIndex = Number(scrolledRows[0].dataset.index);
  assert.equal(firstIndex, 995);
  assert.equal(
    container.querySelector(".av-agent-virtual-list-window").style.transform,
    `translateY(${995 * 32}px)`,
  );
  assert.match(scrolledRows[5].textContent, /Item 1000/);

  // Empty state renders when items is empty.
  const emptyMount = mount(AgentVirtualList, {
    items: [],
    itemHeight: 32,
    getKey: (_, i) => i,
    renderItem: () => null,
    emptyState: React.createElement("p", null, "No items"),
  });
  assert.match(emptyMount.container.textContent, /No items/);
});

test("AgentMarkdown with streaming=true renders settled + tail chunks and preserves security, CodeFrame, and callouts", async () => {
  const links = [];
  const lead = Array.from({ length: 6 }, (_, i) => `Section ${i}: ${"streaming markdown content ".repeat(14)}`).join("\n\n");
  const full = [
    lead,
    "```ts\nconst answer = 42;\nconsole.log(answer);\n```",
    "> [!WARNING]\n> Beware [safe](https://example.com/safe) and [bad](javascript:alert(1)).",
    "<script>alert(1)</script> Tail paragraph.",
  ].join("\n\n");

  const { container } = mount(AgentMarkdown, {
    content: full,
    streaming: true,
    onLink: (link) => links.push(link),
  });
  await settle(100);

  // Verify settled + tail split produces multiple rendered sections and keeps full text.
  const split = splitMarkdownBlocks(full);
  assert.ok(split.settled.length >= 1, "expected settled chunks");
  assert.match(container.textContent, /Section 0:/);
  assert.match(container.textContent, /Tail paragraph\./);

  // Security invariants: zero <a href> and no script elements.
  assert.equal(container.querySelector("script"), null);
  assert.equal(container.querySelectorAll("a").length, 0);
  assert.equal(container.querySelectorAll("[href]").length, 0);

  const safeControl = container.querySelector('[data-av-agent-link="https://example.com/safe"]');
  assert.ok(safeControl, "safe link control rendered");
  await act(async () => safeControl.click());
  assert.deepEqual(links, [{ href: "https://example.com/safe", text: "safe" }]);

  // GFM callout rendered properly.
  const warning = container.querySelector('aside.av-agent-md-callout[data-callout="warning"]');
  assert.ok(warning, "warning callout rendered");
  assert.equal(warning.querySelector(".av-agent-md-callout-title")?.textContent, "Warning");

  // CodeFrame copy & wrap work identically in streaming mode.
  const frame = container.querySelector(".av-agent-md-code");
  assert.ok(frame);
  assert.equal(frame.dataset.language, "ts");
  assert.equal(frame.dataset.wrap, "false");
  await act(async () => container.querySelector(".av-agent-md-wrap").click());
  assert.equal(frame.dataset.wrap, "true");

  let copied = null;
  Object.defineProperty(globalThis.navigator, "clipboard", {
    configurable: true,
    value: { writeText: async (value) => { copied = value; } },
  });
  await act(async () => container.querySelector(".av-agent-md-copy").click());
  assert.equal(copied, "const answer = 42;\nconsole.log(answer);");
});
