import { afterEach } from "node:test";
import React, { act } from "react";
import { Window } from "happy-dom";

export const window = new Window({ url: "http://localhost/" });
for (const name of ["document", "HTMLElement", "HTMLInputElement", "HTMLTextAreaElement", "Element", "Node", "ResizeObserver", "MutationObserver"])
  globalThis[name] = window[name];
globalThis.window = window;
globalThis.getComputedStyle = window.getComputedStyle.bind(window);
globalThis.requestAnimationFrame = window.requestAnimationFrame.bind(window);
globalThis.cancelAnimationFrame = window.cancelAnimationFrame.bind(window);
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const { createRoot } = await import("react-dom/client");
const roots = [];

export function mount(Component, props = {}) {
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  roots.push(root);
  const render = (next = props) => act(() => root.render(React.createElement(Component, next)));
  render();
  return { container, render, unmount: () => act(() => root.unmount()) };
}

export function input(element, value) {
  const proto = element.tagName === "TEXTAREA" ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
  act(() => {
    Object.getOwnPropertyDescriptor(proto, "value").set.call(element, value);
    element.dispatchEvent(new window.Event("input", { bubbles: true }));
  });
}

afterEach(() => {
  act(() => roots.splice(0).forEach((root) => root.unmount()));
  document.body.replaceChildren();
});
