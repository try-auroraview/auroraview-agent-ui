import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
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

test("no Markdown link ever renders a navigable href; unsafe URLs never reach the host", async () => {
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
  assert.equal(container.querySelectorAll("a").length, 0);
  assert.equal(container.querySelectorAll("[href]").length, 0);
  const controls = [...container.querySelectorAll("[data-av-agent-link]")];
  // Only the safe URL becomes a host-driven control; unsafe URLs stay inert text.
  assert.equal(controls.length, 1);
  assert.equal(controls[0].getAttribute("data-av-agent-link"), "https://example.com");
  assert.equal(controls[0].getAttribute("role"), "link");
  assert.equal(controls[0].getAttribute("tabindex"), "0");
  await act(async () => controls[0].click());
  assert.deepEqual(links, [{ href: "https://example.com", text: "safe" }]);
  assert.equal(container.querySelectorAll("button.av-agent-md-media").length, 1);
  await act(async () => container.querySelector("button.av-agent-md-media").click());
  assert.deepEqual(media, [{ src: "https://example.com/p.png", alt: "picture" }]);
  assert.equal(container.querySelectorAll("img").length, 0);
});

test("links activate only through a host callback by mouse or keyboard", async () => {
  const links = [];
  const { container } = await renderMarkdown({
    content: "[打开链接](https://example.com/a)",
    onLink: (link) => links.push(link),
  });
  const control = container.querySelector("[data-av-agent-link]");
  assert.ok(control, "host-driven link control is present");
  await act(async () => {
    control.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  });
  assert.deepEqual(links, [{ href: "https://example.com/a", text: "打开链接" }]);
  await act(async () => control.click());
  assert.equal(links.length, 2);
});

test("linked image renders one flat media control, not nested interactives", async () => {
  const links = [];
  const media = [];
  const { container } = await renderMarkdown({
    content: "[![logo](https://example.com/logo.png)](https://example.com/target) and [text](https://example.com/text)",
    onLink: (link) => links.push(link),
    onMedia: (item) => media.push(item),
  });
  const preview = container.querySelector("button.av-agent-md-media");
  const controls = [...container.querySelectorAll("[data-av-agent-link]")];
  assert.ok(preview, "media preview button is present");
  assert.equal(controls.length, 1, "only the plain text link stays a link control");
  assert.equal(controls[0].contains(preview), false, "no interactive control is nested in another");

  // A linked image is exactly one Tab stop (the media button); the plain link is another.
  const focusable = [...container.querySelectorAll("button, [tabindex], a[href]")];
  assert.deepEqual(focusable, [preview, controls[0]], "flat Tab order: media then link");
  for (const node of focusable) assert.equal(node.getAttribute("tabindex") === "-1", false);

  // Mouse: each control reports exactly its own callback.
  await act(async () => preview.click());
  assert.deepEqual(media, [{ src: "https://example.com/logo.png", alt: "logo" }]);
  assert.deepEqual(links, [], "preview click never navigates");
  await act(async () => controls[0].click());
  assert.deepEqual(links, [{ href: "https://example.com/text", text: "text" }]);

  // Keyboard: the media button activates on Enter/Space with native semantics;
  // the link keeps its explicit Enter/Space handling. Neither triggers the other.
  media.length = 0;
  links.length = 0;
  await act(async () => {
    preview.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    preview.click(); // browser synthesizes a click from native button keyboard activation
  });
  assert.equal(media.length, 1, "Enter activates the preview once");
  assert.deepEqual(links, [], "Enter on preview never navigates");
  await act(async () => {
    controls[0].dispatchEvent(new window.KeyboardEvent("keydown", { key: " ", bubbles: true }));
  });
  assert.deepEqual(links, [{ href: "https://example.com/text", text: "text" }], "Space activates the link");
  assert.equal(media.length, 1, "Space on link never previews");
});

test("mixed image+text and bold-wrapped image links keep flat, independent controls", async () => {
  for (const content of [
    "[![logo](https://example.com/logo.png) caption](https://example.com/target)",
    "[**![logo](https://example.com/logo.png)**](https://example.com/target)",
    "[before **![logo](https://example.com/logo.png)** after](https://example.com/target)",
  ]) {
    const links = [];
    const media = [];
    const { container } = await renderMarkdown({
      content,
      onLink: (link) => links.push(link),
      onMedia: (item) => media.push(item),
    });
    const preview = container.querySelector("button.av-agent-md-media");
    const link = container.querySelector("[data-av-agent-link]");
    assert.ok(preview, `media preview rendered for: ${content}`);
    // Neither a direct child nor a descendant of a formatting wrapper may be
    // nested inside the focusable link (axe nested-interactive).
    assert.equal(link?.contains(preview) ?? false, false, `no nested interactive for: ${content}`);
    assert.equal(preview.closest("[data-av-agent-link]"), null, `preview is outside the link for: ${content}`);

    // One click on the preview triggers only onMedia, never onLink.
    await act(async () => preview.click());
    assert.deepEqual(media, [{ src: "https://example.com/logo.png", alt: "logo" }]);
    assert.deepEqual(links, [], `preview click must not navigate for: ${content}`);

    // Enter/Space on the preview never bubbles into the link's navigation.
    media.length = 0;
    for (const key of ["Enter", " "]) {
      await act(async () => {
        preview.dispatchEvent(new window.KeyboardEvent("keydown", { key, bubbles: true }));
      });
      assert.deepEqual(links, [], `${key} on preview must not navigate for: ${content}`);
    }

    // If text survived extraction, its link stays independently activatable.
    if (link) {
      await act(async () => link.click());
      assert.equal(links.length, 1, `text link still navigates for: ${content}`);
      assert.equal(media.length, 0, `text link never previews for: ${content}`);
      await act(async () => {
        link.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
      });
      assert.equal(links.length, 2, `text link activates by keyboard for: ${content}`);
      assert.equal(media.length, 0, `keyboard link activation never previews for: ${content}`);
    }
  }
});

test("links left with only whitespace after media extraction render no focusable link", async () => {
  for (const content of [
    "[![a](https://example.com/a.png) ![b](https://example.com/b.png)](https://example.com/target)",
    "[**![a](https://example.com/a.png) ![b](https://example.com/b.png)**](https://example.com/target)",
  ]) {
    const links = [];
    const media = [];
    const { container } = await renderMarkdown({
      content,
      onLink: (link) => links.push(link),
      onMedia: (item) => media.push(item),
    });
    const previews = [...container.querySelectorAll("button.av-agent-md-media")];
    assert.equal(previews.length, 2, `two previews for: ${content}`);
    // Whitespace left after extracting both images is not a visible link name.
    assert.equal(container.querySelectorAll("[data-av-agent-link]").length, 0, `no empty link for: ${content}`);
    const focusable = [...container.querySelectorAll("button, [tabindex], a[href]")];
    assert.deepEqual(focusable, previews, `only previews are focusable for: ${content}`);
    for (const preview of previews) {
      await act(async () => preview.click());
      assert.deepEqual(links, [], `preview click must not navigate for: ${content}`);
    }
    assert.deepEqual(media, [
      { src: "https://example.com/a.png", alt: "a" },
      { src: "https://example.com/b.png", alt: "b" },
    ]);
    for (const key of ["Enter", " "]) {
      await act(async () => {
        previews[0].dispatchEvent(new window.KeyboardEvent("keydown", { key, bubbles: true }));
      });
      assert.deepEqual(links, [], `${key} on preview must not navigate for: ${content}`);
    }
  }
});

test("linked image with no media callback stays an inert link, never a nested interactive", async () => {
  const links = [];
  const { container } = await renderMarkdown({
    content: "[![logo](https://example.com/logo.png)](https://example.com/target)",
    onLink: (link) => links.push(link),
  });
  const link = container.querySelector("[data-av-agent-link]");
  assert.ok(link, "without onMedia the image stays a host-driven link");
  assert.equal(container.querySelector("button.av-agent-md-media"), null, "no nested media button");
  assert.equal(link.querySelector("[role='img']")?.getAttribute("aria-label"), "logo", "image name is preserved");
  await act(async () => link.click());
  assert.deepEqual(links, [{ href: "https://example.com/target", text: "logo" }], "image alt is the link name");
});

test("each link keeps its visible text as the screen-reader name", async () => {
  const { container } = await renderMarkdown({
    content: "[First link](https://example.com/1) and [Second link](https://example.com/2)",
    onLink: () => {},
  });
  const controls = [...container.querySelectorAll("[data-av-agent-link]")];
  assert.equal(controls.length, 2);
  // A fixed aria-label would override the per-link text for assistive tech.
  for (const control of controls) {
    assert.equal(control.hasAttribute("aria-label"), false, "no fixed aria-label overriding visible text");
  }
  assert.deepEqual(controls.map((control) => control.textContent), ["First link", "Second link"]);
  // A tooltip may remain, but it is not the accessible name.
  for (const control of controls) assert.equal(control.getAttribute("title"), "Open link");
});

test("CJK, partial links, and Markdown without callbacks stay inert with no href", async () => {
  const { container } = await renderMarkdown({ content: "## 中文\n**未完成** [链接](https://example.com" });
  assert.match(container.textContent, /中文/);
  assert.equal(container.querySelector("a"), null);
  const withoutCallbacks = await renderMarkdown({
    content: "[open](https://example.com) ![img](https://example.com/i.png)",
  });
  assert.equal(withoutCallbacks.container.querySelectorAll("a").length, 0);
  assert.equal(withoutCallbacks.container.querySelectorAll("[href]").length, 0);
  assert.equal(withoutCallbacks.container.querySelectorAll("[data-av-agent-link]").length, 0);
  assert.equal(withoutCallbacks.container.querySelectorAll("[role='link']").length, 0);
  assert.match(withoutCallbacks.container.textContent, /open/);
  assert.equal(withoutCallbacks.container.querySelectorAll("button.av-agent-md-media").length, 0);
});

test("Markdown is a dedicated subpath, not part of the root or source registry", async () => {
  const root = await import("../dist/index.js");
  const subpath = await import("../dist/agent-markdown.js");
  assert.equal(root.AgentMarkdown, undefined);
  assert.equal(typeof subpath.AgentMarkdown, "function");
  // Read the source registry and sources directly so the test is self-contained:
  // `npm test` only builds TypeScript and does not produce dist/registry artifacts.
  const registry = JSON.parse(readFileSync(new URL("../registry.json", import.meta.url), "utf8"));
  const workspace = registry.items.find((item) => item.name === "agent-workspace");
  const files = workspace.files.map((f) => f.path);
  assert.equal(files.includes("src/agent-markdown.tsx"), false);
  for (const path of ["src/index.ts", "src/thread.tsx"]) {
    const content = readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
    assert.equal(/agent-markdown/.test(content), false, `${path} must not import the markdown subpath`);
  }
});

test("standalone Markdown declares a query container for narrow-dock styling", () => {
  const css = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");
  const rule = /\.av-agent-markdown\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
  assert.match(rule, /container-type:\s*inline-size/);
  assert.match(css, /@container\s*\(max-width:\s*360px\)/);
});

test("Markdown tokens resolve in both light and dark host themes", () => {
  const css = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");
  const themes = readFileSync(new URL("../src/themes.css", import.meta.url), "utf8");
  assert.match(css, /\.av-agent-markdown\s+a[^{]*\{[^}]*--av-agent-link/);
  assert.match(css, /\.av-agent-md-code\s*\{[^}]*--av-agent-code-bg/);
  for (const theme of ["dark", "light"]) {
    const block = new RegExp(`\\[data-agent-theme="${theme}"\\]\\s*\\{([\\s\\S]*?)\\}`).exec(themes)?.[1] ?? "";
    assert.match(block, /--av-agent-code-bg:/);
    assert.match(block, /--av-agent-link:/);
    assert.match(block, /--av-agent-text:/);
  }
});

test("AgentThread keeps its own lazy renderer, public API, and inert links", async () => {
  const { container } = mount(AgentThread, {
    messages: [{ id: "m1", role: "assistant", content: "```rust\nfn main() {}\n```\n\n[docs](https://example.com)" }],
    enabled: true,
    onSend: async () => {},
  });
  await settle();
  assert.match(container.textContent, /fn main/);
  // The thread keeps Streamdown's own code rendering (no standalone code frame).
  assert.equal(container.querySelectorAll(".av-agent-md-copy").length, 0);
  assert.equal(container.querySelector("textarea") !== null, true);
  assert.equal(container.querySelector("[data-agent-skin]")?.dataset.agentSkin, "minimal");
  assert.equal(container.querySelectorAll("a[href='https://example.com']").length, 1);
});

test("CodeFrame toggles word-wrap cleanly without affecting copy behavior", async () => {
  const { container } = await renderMarkdown({
    content: "```py\nprint('a very long line for wrapping')\n```",
    labels: { wrap: "Wrap lines", unwrap: "Unwrap lines" },
  });
  const frame = container.querySelector(".av-agent-md-code");
  const wrapBtn = container.querySelector(".av-agent-md-wrap");
  assert.ok(frame);
  assert.ok(wrapBtn);
  assert.equal(frame.dataset.wrap, "false");
  assert.equal(wrapBtn.getAttribute("aria-pressed"), "false");
  assert.equal(wrapBtn.textContent, "Wrap lines");

  await act(async () => wrapBtn.click());
  assert.equal(frame.dataset.wrap, "true");
  assert.equal(wrapBtn.getAttribute("aria-pressed"), "true");
  assert.equal(wrapBtn.textContent, "Unwrap lines");

  await act(async () => wrapBtn.click());
  assert.equal(frame.dataset.wrap, "false");
  assert.equal(wrapBtn.textContent, "Wrap lines");

  let copied = null;
  Object.defineProperty(globalThis.navigator, "clipboard", {
    configurable: true,
    value: { writeText: async (value) => { copied = value; } },
  });
  await act(async () => container.querySelector(".av-agent-md-copy").click());
  assert.equal(copied, "print('a very long line for wrapping')");
});

test("GFM alert blockquotes render semantic callouts while keeping links and media host-safe", async () => {
  const links = [];
  const media = [];
  const { container } = await renderMarkdown({
    content: [
      "> [!WARNING]",
      "> Check [safety docs](https://example.com/safe), [bad](javascript:alert(1)), and ![thumb](https://example.com/t.png).",
      "",
      "> [!NOTE] Quick inline note.",
      "",
      "> Ordinary quotation stays a blockquote.",
    ].join("\n"),
    onLink: (link) => links.push(link),
    onMedia: (item) => media.push(item),
  });

  const warning = container.querySelector('aside.av-agent-md-callout[data-callout="warning"]');
  assert.ok(warning, "warning callout aside is rendered");
  assert.equal(warning.querySelector(".av-agent-md-callout-title")?.textContent, "Warning");
  assert.doesNotMatch(warning.textContent, /\[!WARNING\]/);
  assert.match(warning.textContent, /Check safety docs/);

  const note = container.querySelector('aside.av-agent-md-callout[data-callout="note"]');
  assert.ok(note, "note callout aside is rendered");
  assert.equal(note.querySelector(".av-agent-md-callout-title")?.textContent, "Note");
  assert.doesNotMatch(note.textContent, /\[!NOTE\]/);
  assert.match(note.textContent, /Quick inline note\./);

  const plainQuote = container.querySelector("blockquote");
  assert.ok(plainQuote, "plain blockquote stays a blockquote");
  assert.match(plainQuote.textContent, /Ordinary quotation/);

  // Security invariants hold inside callouts: no navigable <a href>, unsafe URLs inert, callbacks work.
  assert.equal(container.querySelectorAll("a").length, 0);
  assert.equal(container.querySelectorAll("[href]").length, 0);
  const safeLink = warning.querySelector('[data-av-agent-link="https://example.com/safe"]');
  assert.ok(safeLink);
  await act(async () => safeLink.click());
  assert.deepEqual(links, [{ href: "https://example.com/safe", text: "safety docs" }]);

  const previewBtn = warning.querySelector("button.av-agent-md-media");
  assert.ok(previewBtn);
  await act(async () => previewBtn.click());
  assert.deepEqual(media, [{ src: "https://example.com/t.png", alt: "thumb" }]);
});
