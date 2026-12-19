import assert from "node:assert/strict";
import test from "node:test";
import { act, createRef } from "react";
import { input, mount } from "./dom.mjs";
import {
  AgentFilePreview, applyAgentTextEdit, detectAgentFileFormat,
  formatAgentJson, splitAgentFileMetadata,
} from "@auroraview/agent-ui/file-preview";

const memory = "\uFEFF---\r\nname: studio\r\nmetadata:\r\n  node_type: memory\r\n---\r\n" +
  "<!-- 请保留这条注释 -->\r\n# 工作习惯\r\n\r\n**中文**和 `inline`\r\n\r\n" +
  "A | B\r\n---|---\r\n1|2\r\n\r\n```html\r\n<!-- literal -->\r\n```\r\n";

test("Memory metadata and comments are distinct from Markdown fences and the host note", async () => {
  const copied = [];
  const { container } = mount(AgentFilePreview, {
    content: memory, fileName: "memory/MEMORY.MD", note: "文件说明",
    labels: { metadata: "元数据", comment: "注释", raw: "原文", copy: "复制", copied: "已复制" },
    onCopy: source => { copied.push(source); },
  });
  assert.equal(container.querySelector("aside").textContent, "文件说明");
  assert.equal(container.querySelector("summary").textContent, "元数据");
  assert.match(container.querySelector("details pre").textContent, /  node_type: memory/);
  assert.equal(container.querySelector('[role=note]').textContent, "请保留这条注释");
  assert.equal(container.querySelector('[role=note]').getAttribute("aria-label"), "注释");
  assert.equal(container.querySelector("article h1").textContent, "工作习惯");
  assert.equal(container.querySelector("strong").textContent, "中文");
  assert.equal(container.querySelector("td").textContent, "1");
  assert.equal(container.querySelector("pre code").textContent, "<!-- literal -->\n");
  act(() => container.querySelector('[title="原文"]').click());
  assert.equal(container.querySelector("article pre").textContent, memory);
  await act(async () => container.querySelector('[title="复制"]').click());
  assert.deepEqual(copied, [memory]);
  assert.equal(container.querySelector('[role=status]').textContent, "已复制");
});

test("no embeds, network sinks, links, HTML execution or diagrams in a file preview", () => {
  const content = [
    "![portrait](https://example.org/a.png) [run](javascript:alert) [site](https://example.org) ![file](file:///x)",
    '<img src="https://example.org/raw"><script>alert(1)</script><iframe srcdoc="test"></iframe>',
    '<svg onload="alert(1)"><use href="x"/></svg>',
    "inline <!-- secret --> end",
    "```mermaid\ngraph TD; A-->B\n```",
  ].join("\n\n");
  const { container } = mount(AgentFilePreview, { content, fileName: "test.md" });
  assert.equal(container.querySelector("article img, article svg, script, iframe, object, audio, video, [href], [src], [srcset], [style]"), null);
  assert.match(container.textContent, /portrait/);
  assert.match(container.textContent, /<script>/);
  assert.equal(container.querySelector('[role=note]').textContent, "secret");
  assert.match(container.querySelector("article code").textContent, /graph TD/);
});

test("controlled split editor retains mixed line endings, BOM, trailing whitespace and selection identity", () => {
  const content = "\uFEFF# 标题\r\ncheck  \n最后\r\n";
  const ref = createRef();
  const updates = [], modes = [];
  const props = { content, fileName: "identity.md", mode: "split", editorRef: ref,
    onChange: value => updates.push(value), onModeChange: id => modes.push(id) };
  const { container, render } = mount(AgentFilePreview, props);
  const editor = ref.current;
  assert.equal(editor.value, "\uFEFF# 标题\ncheck  \n最后\n");
  input(editor, editor.value.replace("check", "已完成"));
  assert.deepEqual(updates, [content.replace("check", "已完成")]);
  render({ ...props, content: updates[0] });
  assert.equal(ref.current, editor);
  assert.match(container.querySelector("article").textContent, /已完成/);
  act(() => container.querySelector('[aria-label="View source"]').click());
  assert.deepEqual(modes, ["raw"]);
  assert.equal(ref.current, editor);
  render({ ...props, onChange: undefined });
  assert.equal(ref.current, null);
  assert.equal(container.querySelector("textarea"), null);
  assert.equal(applyAgentTextEdit("a\r\nb\r\n", "a\nb\nc\n"), "a\r\nb\r\nc\r\n");
  assert.equal(applyAgentTextEdit(content, editor.value.replace("已完成", "check")), content);
});

test("JSON, JSONL and malformed metadata fall back without coercing literals", () => {
  const json = '{"x":9007199254740993,"x":1.0000,"s":"<img> \\" :,", "a":[{},[]]}';
  const formatted = formatAgentJson(json);
  assert.match(formatted, /9007199254740993/);
  assert.match(formatted, /1\.0000/);
  assert.equal(formatted.match(/"x"/g).length, 2);
  assert.deepEqual(JSON.parse(formatted), JSON.parse(json));
  assert.equal(formatAgentJson('{}\n[]', true), "{}\n\n[]");
  assert.equal(formatAgentJson('{}\n[x]', true), undefined);
  for (const source of ["before\n---\nx: 1\n---", "---\nheading\n---", "---\nx: 1"])
    assert.deepEqual(splitAgentFileMetadata(source), { body: source });
  const { container } = mount(AgentFilePreview, { fileName: "broken.json", content: "{oops", labels: { invalidJson: "格式有误" } });
  assert.equal(container.querySelector("pre").textContent, "{oops");
  assert.equal(container.querySelector("article [role=status]").textContent, "格式有误");
});

test("quoted tables handle multiline data, stay bounded and never interpret cells", () => {
  const { container, render } = mount(AgentFilePreview, {
    fileName: "C:\\abc\\export.CSV", content: 'a,b\n"1,2","one\ntwo"\n=1+1,<script>\n',
  });
  assert.deepEqual([...container.querySelectorAll("td")].map(el => el.textContent), ["1,2", "one\ntwo", "=1+1", "<script>"]);
  render({ fileName: "data.tsv", content: "a\tb\n" + "1\t2\n".repeat(230) });
  assert.equal(container.querySelectorAll("tbody tr").length, 200);
  assert.match(container.querySelector("article").textContent, /Partial preview/);
  render({ fileName: "data.csv", content: 'a,b\n"unclosed' });
  assert.equal(container.querySelector("pre").textContent, 'a,b\n"unclosed');
});

test("code and very long CJK text stay literal, source copy errors are announced", async () => {
  const content = "路径\\和空格".repeat(5000) + "<script>x</script>";
  const { container, render } = mount(AgentFilePreview, { fileName: "tool.py", content,
    onCopy: async () => { throw new Error("denied"); } });
  assert.equal(container.querySelector("code").textContent, content);
  await act(async () => container.querySelector('[title="Copy source"]').click());
  assert.equal(container.querySelector('[role=status]').textContent, "Copy failed");
  render({ content, fileName: "log.txt", showToolbar: false });
  assert.equal(container.querySelector("article").textContent, content);
  assert.equal(container.querySelector("button"), null);
  assert.equal(detectAgentFileFormat("MEMORY.MD"), "markdown");
});
