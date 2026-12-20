import test from "node:test";
import assert from "node:assert/strict";
import React, { act, useState } from "react";
import { mount, input, window } from "./dom.mjs";
import {
  AgentAccordion,
  AgentAdaptiveSheet,
  AgentAlertBanner,
  AgentAppShell,
  AgentBadge,
  AgentBreadcrumbs,
  AgentButton,
  AgentCard,
  AgentCheckbox,
  AgentDrawer,
  AgentDropdownMenu,
  AgentDropZone,
  AgentEmptyState,
  AgentInput,
  AgentKeyValueList,
  AgentOverlayProvider,
  AgentPopover,
  AgentProcessConsole,
  AgentProgressBar,
  AgentRadioGroup,
  AgentSearchInput,
  AgentSelect,
  AgentShortcutList,
  AgentSkeleton,
  AgentSlider,
  AgentSwitch,
  AgentTabs,
  AgentTagFilterBar,
  AgentToastProvider,
  AgentTooltip,
  useAgentToast,
} from "../dist/index.js";

test("AgentButton, AgentBadge, AgentTagFilterBar, and AgentSearchInput handle interaction and clear states", () => {
  let clicked = 0;
  const toggled = [];
  let cleared = 0;
  let searchVal = "";

  function Harness() {
    const [selected, setSelected] = useState(new Set(["ui"]));
    const [q, setQ] = useState("");
    return React.createElement(
      "div",
      null,
      React.createElement(AgentButton, { variant: "primary", onClick: () => clicked++ }, "Run Demo"),
      React.createElement(AgentBadge, { tone: "success", dot: true, onRemove: () => clicked++ }, "Ready"),
      React.createElement(AgentTagFilterBar, {
        options: [
          { id: "ui", label: "UI", count: 4 },
          { id: "ai", label: "AI", count: 2 },
        ],
        selected,
        onToggle: (id) => {
          toggled.push(id);
          setSelected((prev) => {
            const next = new Set(prev);
            next.has(id) ? next.delete(id) : next.add(id);
            return next;
          });
        },
        onClear: () => {
          cleared++;
          setSelected(new Set());
        },
      }),
      React.createElement(AgentSearchInput, {
        value: q,
        shortcutHint: "⌘K",
        onChange: (next) => {
          searchVal = next;
          setQ(next);
        },
      }),
    );
  }

  const { container } = mount(Harness);
  const runBtn = container.querySelector(".av-ui-btn");
  act(() => runBtn.click());
  assert.equal(clicked, 1);

  const removeBadgeBtn = container.querySelector(".av-ui-badge-remove");
  act(() => removeBadgeBtn.click());
  assert.equal(clicked, 2);

  const chips = container.querySelectorAll(".av-ui-tag-chip");
  assert.equal(chips[0].getAttribute("aria-pressed"), "true");
  act(() => chips[1].click());
  assert.deepEqual(toggled, ["ai"]);
  assert.equal(chips[1].getAttribute("aria-pressed"), "true");

  const clearTagsBtn = container.querySelector(".av-ui-tag-clear");
  act(() => clearTagsBtn.click());
  assert.equal(cleared, 1);

  const searchBox = container.querySelector('input[role="searchbox"]');
  input(searchBox, "webview");
  assert.equal(searchVal, "webview");
  const clearSearchBtn = container.querySelector(".av-ui-search-clear");
  assert.ok(clearSearchBtn);
  act(() => clearSearchBtn.click());
  assert.equal(searchVal, "");
});

test("AgentSwitch, AgentCheckbox, AgentRadioGroup, AgentSelect, and AgentInput enforce ARIA contracts", () => {
  const events = [];

  function FormHarness() {
    const [sw, setSw] = useState(false);
    const [cb, setCb] = useState(false);
    const [radio, setRadio] = useState("external");
    const [sel, setSel] = useState("dark");
    const [val, setVal] = useState("");
    return React.createElement(
      "div",
      null,
      React.createElement(AgentSwitch, {
        checked: sw,
        label: "Developer Mode",
        onChange: (next) => {
          events.push(["switch", next]);
          setSw(next);
        },
      }),
      React.createElement(AgentCheckbox, {
        checked: cb,
        label: "Enable telemetry",
        onChange: (next) => {
          events.push(["checkbox", next]);
          setCb(next);
        },
      }),
      React.createElement(AgentRadioGroup, {
        label: "Run mode",
        value: radio,
        options: [
          { value: "external", label: "External" },
          { value: "console", label: "Console" },
        ],
        onChange: (next) => {
          events.push(["radio", next]);
          setRadio(next);
        },
      }),
      React.createElement(AgentSelect, {
        label: "Theme",
        value: sel,
        options: [
          { value: "dark", label: "Dark Studio" },
          { value: "light", label: "Warm Light" },
        ],
        onChange: (next) => {
          events.push(["select", next]);
          setSel(next);
        },
      }),
      React.createElement(AgentInput, {
        label: "Port",
        value: val,
        error: val === "0" ? "Invalid port" : undefined,
        onChange: (e) => setVal(e.target.value),
      }),
    );
  }

  const { container } = mount(FormHarness);
  const swBtn = container.querySelector('[role="switch"]');
  assert.equal(swBtn.getAttribute("aria-checked"), "false");
  act(() => swBtn.click());
  assert.equal(swBtn.getAttribute("aria-checked"), "true");

  const radios = container.querySelectorAll('[role="radio"]');
  assert.equal(radios[0].getAttribute("aria-checked"), "true");
  act(() => {
    radios[0].dispatchEvent(new window.KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
  });
  assert.equal(radios[1].getAttribute("aria-checked"), "true");

  const combo = container.querySelector('[role="combobox"]');
  act(() => combo.click());
  const opts = container.querySelectorAll('[role="option"]');
  assert.equal(opts.length, 2);
  act(() => opts[1].click());
  assert.equal(combo.textContent.trim(), "Warm Light");

  const portInput = container.querySelector(".av-ui-input");
  input(portInput, "0");
  assert.equal(portInput.getAttribute("aria-invalid"), "true");
  assert.match(container.querySelector(".av-ui-field-error").textContent, /Invalid port/);
});

test("AgentSlider updates via onInput, onChange, and pointer-coordinate drag stepping (WebView2 guardrail)", () => {
  const values = [];

  function SliderHarness() {
    const [val, setVal] = useState(20);
    return React.createElement(AgentSlider, {
      label: "Zoom",
      min: 0,
      max: 100,
      step: 5,
      unit: "%",
      value: val,
      onChange: (next) => {
        values.push(next);
        setVal(next);
      },
    });
  }

  const { container } = mount(SliderHarness);
  const wrap = container.querySelector(".av-ui-slider-track-wrap");
  const range = container.querySelector('input[type="range"]');

  // Mock bounding box for pointer stepping
  wrap.getBoundingClientRect = () => ({
    left: 100,
    top: 0,
    width: 200,
    height: 30,
    right: 300,
    bottom: 30,
    x: 100,
    y: 0,
    toJSON: () => ({}),
  });

  act(() => {
    wrap.dispatchEvent(new window.PointerEvent("pointerdown", { clientX: 250, button: 0, buttons: 1, bubbles: true }));
  });
  assert.equal(values.at(-1), 75);
  assert.equal(container.querySelector(".av-ui-slider-value").textContent, "75%");

  act(() => {
    wrap.dispatchEvent(new window.PointerEvent("pointermove", { clientX: 280, button: 0, buttons: 1, bubbles: true }));
  });
  assert.equal(values.at(-1), 90);
  assert.equal(range.getAttribute("aria-valuenow"), "90");

  input(range, "45");
  assert.equal(values.at(-1), 45);
});

test("AgentTabs, AgentAccordion, AgentDropdownMenu, AgentPopover, AgentTooltip, and AgentBreadcrumbs support keyboard flows", () => {
  const menuActions = [];

  function NavHarness() {
    return React.createElement(
      "div",
      null,
      React.createElement(AgentBreadcrumbs, {
        items: [
          { id: "home", label: "Gallery", onClick: () => menuActions.push("home") },
          { id: "cat", label: "Window" },
        ],
      }),
      React.createElement(AgentTabs, {
        defaultValue: "general",
        items: [
          { id: "general", label: "General", content: "General Pane" },
          { id: "theme", label: "Appearance", content: "Theme Pane" },
        ],
      }),
      React.createElement(AgentAccordion, {
        type: "single",
        items: [
          { id: "a", title: "Step 1", content: "Details A" },
          { id: "b", title: "Step 2", content: "Details B" },
        ],
      }),
      React.createElement(AgentDropdownMenu, {
        trigger: React.createElement("button", { type: "button", className: "menu-btn" }, "Actions"),
        items: [
          { id: "copy", label: "Copy Source", onSelect: () => menuActions.push("copy") },
          { id: "run", label: "Run Demo", onSelect: () => menuActions.push("run") },
        ],
      }),
      React.createElement(
        AgentPopover,
        {
          title: "Quick Filter",
          trigger: React.createElement("button", { type: "button", className: "pop-btn" }, "Filter"),
        },
        "Popover Body",
      ),
      React.createElement(
        AgentTooltip,
        { content: "Open settings", shortcut: "⌘," },
        React.createElement("button", { type: "button", className: "tip-btn" }, "Settings"),
      ),
    );
  }

  const { container } = mount(NavHarness);
  const tabs = container.querySelectorAll('[role="tab"]');
  assert.equal(tabs[0].getAttribute("aria-selected"), "true");
  assert.match(container.querySelector('[role="tabpanel"]').textContent, /General Pane/);
  act(() => {
    tabs[0].dispatchEvent(new window.KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
  });
  assert.equal(tabs[1].getAttribute("aria-selected"), "true");
  assert.match(container.querySelector('[role="tabpanel"]').textContent, /Theme Pane/);

  const accBtns = container.querySelectorAll(".av-nav-accordion-trigger");
  act(() => accBtns[0].click());
  assert.equal(accBtns[0].getAttribute("aria-expanded"), "true");
  act(() => accBtns[1].click());
  assert.equal(accBtns[0].getAttribute("aria-expanded"), "false");
  assert.equal(accBtns[1].getAttribute("aria-expanded"), "true");

  act(() => container.querySelector(".menu-btn").click());
  const menuItems = container.querySelectorAll('[role="menuitem"]');
  assert.equal(menuItems.length, 2);
  act(() => menuItems[1].click());
  assert.deepEqual(menuActions, ["run"]);

  act(() => container.querySelector(".pop-btn").click());
  assert.match(container.querySelector(".av-nav-popover-body").textContent, /Popover Body/);

  act(() => container.querySelector(".tip-btn").dispatchEvent(new window.FocusEvent("focusin", { bubbles: true })));
  assert.ok(container.querySelector('[role="tooltip"]'));
});

test("AgentAdaptiveSheet, AgentDrawer bottom side, and AgentToastProvider coordinate occlusion and alerts", () => {
  const occlusionStates = [];
  let closed = 0;

  function OverlayHarness() {
    const [open, setOpen] = useState(true);
    const [drawerOpen, setDrawerOpen] = useState(true);
    const { toast } = useAgentToast();
    return React.createElement(
      "div",
      null,
      React.createElement(
        "button",
        {
          type: "button",
          className: "fire-toast",
          onClick: () => toast({ title: "Demo launched", tone: "success", durationMs: 0 }),
        },
        "Notify",
      ),
      React.createElement(AgentAdaptiveSheet, {
        open,
        title: "Sample Source",
        description: "Inspect Python source",
        onClose: () => {
          closed++;
          setOpen(false);
        },
      }, "print('hello')"),
      React.createElement(AgentDrawer, {
        open: drawerOpen,
        side: "bottom",
        height: "18rem",
        title: "Console",
        onClose: () => setDrawerOpen(false),
      }, "stdout stream"),
    );
  }

  function Root() {
    return React.createElement(
      AgentOverlayProvider,
      { onOcclusionChange: (occ) => occlusionStates.push(occ) },
      React.createElement(AgentToastProvider, null, React.createElement(OverlayHarness)),
    );
  }

  const { container } = mount(Root);
  assert.equal(occlusionStates.at(-1), true);
  assert.ok(container.querySelector('.av-agent-drawer[data-side="bottom"]'));

  act(() => container.querySelector(".fire-toast").click());
  assert.match(container.querySelector('[role="status"]').textContent, /Demo launched/);

  act(() => {
    document.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  });
  assert.equal(closed, 1);
});

test("AgentAppShell, AgentProcessConsole, AgentDropZone, AgentProgressBar, AgentEmptyState, and AgentCard render cleanly", () => {
  const killed = [];
  let cardClicked = 0;

  function ShellHarness() {
    return React.createElement(
      AgentAppShell,
      {
        title: "AuroraView Gallery",
        subtitle: "Standardized Components",
        navItems: [
          { id: "home", label: "Home", icon: "H", active: true, mobileTab: true, onClick: () => {} },
          { id: "ext", label: "Extensions", icon: "E", badge: 3, mobileTab: true, onClick: () => {} },
        ],
        banner: React.createElement(AgentAlertBanner, {
          tone: "warn",
          title: "Restart required",
          description: "Apply newly installed extension",
        }),
      },
      React.createElement(AgentCard, {
        title: "Floating Panel",
        subtitle: "Translucent window sample",
        onClick: () => cardClicked++,
      }),
      React.createElement(AgentProgressBar, { value: 65, label: "Installing", showValue: true }),
      React.createElement(AgentSkeleton, { variant: "text", lines: 2 }),
      React.createElement(AgentEmptyState, { title: "No matches", description: "Try another tag" }),
      React.createElement(AgentDropZone, { title: "Drop extension", description: ".crx or folder" }),
      React.createElement(AgentKeyValueList, { items: [{ label: "Version", value: "0.7.0", mono: true }] }),
      React.createElement(AgentShortcutList, { items: [{ keys: ["⌘", "K"], description: "Command palette" }] }),
      React.createElement(AgentProcessConsole, {
        entries: [
          { id: 1, stream: "stdout", source: "4210", message: "Server ready" },
          { id: 2, stream: "stderr", source: "4210", message: "Deprecation warning" },
        ],
        processes: [{ pid: 4210, label: "floating_panel.py", running: true }],
        onKillProcess: (pid) => killed.push(pid),
      }),
    );
  }

  const { container } = mount(ShellHarness);
  assert.match(container.querySelector(".av-shell-title").textContent, /AuroraView Gallery/);
  assert.ok(container.querySelector('[role="alert"]'));
  assert.equal(container.querySelector('[role="progressbar"]').getAttribute("aria-valuenow"), "65");

  act(() => container.querySelector(".av-ui-card").click());
  assert.equal(cardClicked, 1);

  const stderrPill = Array.from(container.querySelectorAll(".av-shell-console-pill")).find((el) =>
    el.textContent === "stderr",
  );
  act(() => stderrPill.click());
  const lines = container.querySelectorAll(".av-shell-console-line");
  assert.equal(lines.length, 1);
  assert.match(lines[0].textContent, /Deprecation warning/);

  act(() => container.querySelector(".av-shell-console-proc-kill").click());
  assert.deepEqual(killed, [4210]);
});
