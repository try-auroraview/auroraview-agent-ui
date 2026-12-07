import assert from "node:assert/strict";
import test from "node:test";
import { act } from "react";
import { mount } from "./dom.mjs";
import { AgentMarkdown } from "../dist/agent-markdown.js";
import { AgentThread } from "../dist/thread.js";

const settle = async () => { await act(async () => { await new Promise((resolve) => setTimeout(resolve, 50)); }); };

async function renderMarkdown(props) {
  const mounted = mount(AgentMarkdown, props);
  await settle();
  return mounted;
}

test("streaming code frames copy code, number lines, and tolerate partial fences", async () => {
  const { container } = await renderMarkdown({ content: "```ts\nconst x = 1;\nconst y = 2;\n```" });
  const frame = container.querySelector(".av-agent-md-code");
  assert.equal(frame?.dataset.language, "ts");
  assert.equal(container.querySelectorAll(".av-agent-md-lines > span").length, 2);
  assert.match(container.querySelector(".av-agent-md-code-text").textContent, /const y = 2;/);
  let copied = null;
  Object.defineProperty(globalThis.navigator, "clipboard", {
    configurable: true,
    value: { writeText: async (value) => { copied = value; } },
  });
  await act(async () => container.querySelector(".av-agent-md-copy").click());
  assert.equal(copied, "const x = 1;\nconst y = 2;");
  assert.match(container.querySelector('[role="status"]').textContent, /Copied/);
  const partial = await renderMarkdown({ content: "```js\nconst done = true;" });
  assert.equal(partial.container.querySelectorAll(".av-agent-md-lines > span").length, 1);
  assert.match(partial.container.textContent, /const done = true;/);
});

test("clipboard failure is reported instead of claiming success", async () => {
  Object.defineProperty(globalThis.navigator, "clipboard", {
    configurable: true,
    value: { writeText: async () => { throw new Error("denied"); } },
  });
  const { container } = await renderMarkdown({ content: "```\nsecret\n```" });
  await act(async () => container.querySelector(".av-agent-md-copy").click());
  assert.match(container.querySelector('[role="status"]').textContent, /Copy failed/);
  assert.match(container.querySelector(".av-agent-md-copy").textContent, /Copy failed/);
});

test("untrusted content stays content: no active HTML, unsafe URLs, or implicit actions", async () => {
  const links = [];
  const media = [];
  const { container } = await renderMarkdown({
    content: [
      "<img src=x onerror=alert(1)> <script>alert(1)</script>",
      "[safe](https://example.com) [js](javascript:alert(1)) [file](file:///etc/passwd) [data](data:text/html,x)",
      "![picture](https://example.com/p.png) ![inline](data:image/svg+xml;base64,PHN2Zz4=)",
    ].join("\n\n"),
    onLink: (link) => links.push(link),
    onMedia: (item) => media.push(item),
  });
  assert.equal(container.querySelector("script"), null);
  assert.equal(container.querySelector("img[src=x]"), null);
  const anchors = [...container.querySelectorAll("a")];
  assert.equal(anchors.length, 1);
  assert.equal(anchors[0].getAttribute("href"), "https://example.com");
  await act(async () => anchors[0].click());
  assert.deepEqual(links, [{ href: "https://example.com", text: "safe" }]);
  assert.equal(container.querySelectorAll("button.av-agent-md-media").length, 1);
  await act(async () => container.querySelector("button.av-agent-md-media").click());
  assert.deepEqual(media, [{ src: "https://example.com/p.png", alt: "picture" }]);
  assert.equal(container.querySelectorAll("img").length, 0);
});

test("CJK, partial links, and markdown without callbacks remain inert", async () => {
  const { container } = await renderMarkdown({ content: "## 中文\n**未完成** [链接](https://example.com" });
  assert.match(container.textContent, /中文/);
  assert.equal(container.querySelectorAll("a").length, 0);
  const withoutCallbacks = await renderMarkdown({
    content: "[open](https://example.com) ![img](https://example.com/i.png)",
  });
  const anchor = withoutCallbacks.container.querySelector("a");
  assert.equal(anchor.hasAttribute("tabindex"), false);
  assert.equal(withoutCallbacks.container.querySelectorAll("button.av-agent-md-media").length, 0);
});

test("AgentThread keeps streaming markdown and its public API", async () => {
  const { container } = mount(AgentThread, {
    messages: [{ id: "m1", role: "assistant", content: "```rust\nfn main() {}\n```" }],
    enabled: true,
    onSend: async () => {},
  });
  await settle();
  assert.match(container.textContent, /fn main/);
  assert.equal(container.querySelectorAll(".av-agent-md-copy").length, 1);
  assert.equal(container.querySelector("textarea") !== null, true);
  assert.equal(container.querySelector("[data-agent-skin]")?.dataset.agentSkin, "minimal");
});
