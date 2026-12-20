import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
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
  let killed = [];
  let cardClicked = 0;
  let actionClicked = 0;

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
        actions: React.createElement(
          "button",
          { type: "button", className: "card-action-btn", onClick: () => actionClicked++ },
          "Star",
        ),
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

  const cardEl = container.querySelector(".av-ui-card");
  assert.equal(cardEl.getAttribute("role"), null);
  assert.equal(cardEl.querySelectorAll('button button, [role="button"] button').length, 0);
  act(() => cardEl.querySelector(".av-ui-card-hit").click());
  assert.equal(cardClicked, 1);
  act(() => cardEl.querySelector(".card-action-btn").click());
  assert.equal(actionClicked, 1);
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

test("AgentSearchInput omits clear button when disabled", () => {
  let changed = 0;
  function Harness() {
    return React.createElement(AgentSearchInput, {
      value: "shader",
      disabled: true,
      onChange: () => changed++,
    });
  }
  const { container } = mount(Harness);
  assert.equal(container.querySelector(".av-ui-search-clear"), null);
  assert.equal(changed, 0);
});

test("AgentSlider ignores stray pointer moves when not dragging and resets on mouse buttons=0", () => {
  const values = [];
  function Harness() {
    const [val, setVal] = useState(50);
    return React.createElement(AgentSlider, {
      label: "Exposure",
      min: 0,
      max: 100,
      step: 1,
      value: val,
      onChange: (next) => {
        values.push(next);
        setVal(next);
      },
    });
  }
  const { container } = mount(Harness);
  const track = container.querySelector(".av-ui-slider-track-wrap");
  track.getBoundingClientRect = () => ({ left: 0, width: 100, top: 0, height: 24, right: 100, bottom: 24 });

  // Passing over with primary button held from outside drag must NOT update slider
  act(() => {
    track.dispatchEvent(new window.PointerEvent("pointermove", { clientX: 80, buttons: 1, pointerType: "mouse", bubbles: true }));
  });
  assert.deepEqual(values, []);

  // Real drag updates value
  act(() => {
    track.dispatchEvent(new window.PointerEvent("pointerdown", { clientX: 25, button: 0, buttons: 1, pointerType: "mouse", bubbles: true }));
  });
  assert.deepEqual(values, [25]);

  // If mouse button is already released (lost pointerup), hover must reset draggingRef and stop updating
  act(() => {
    track.dispatchEvent(new window.PointerEvent("pointermove", { clientX: 90, buttons: 0, pointerType: "mouse", bubbles: true }));
  });
  assert.deepEqual(values, [25]);

  // Subsequent drag-like move with buttons=1 outside pointerdown must still be ignored
  act(() => {
    track.dispatchEvent(new window.PointerEvent("pointermove", { clientX: 60, buttons: 1, pointerType: "mouse", bubbles: true }));
  });
  assert.deepEqual(values, [25]);
});

test("AgentSelect and AgentDropdownMenu preserve active highlight across inline-array re-renders and restore focus on Escape", () => {
  let rerenderParent;
  function Harness() {
    const [, setTick] = useState(0);
    rerenderParent = () => setTick((n) => n + 1);
    return React.createElement(
      "div",
      null,
      React.createElement(AgentSelect, {
        label: "Engine",
        value: "maya",
        options: [
          { value: "maya", label: "Maya" },
          { value: "blender", label: "Blender" },
          { value: "houdini", label: "Houdini" },
        ],
        onChange: () => {},
      }),
      React.createElement(AgentDropdownMenu, {
        trigger: React.createElement("button", { type: "button", className: "menu-trig" }, "Actions"),
        items: [
          { id: "a", label: "Alpha", onSelect: () => {} },
          { id: "b", label: "Beta", onSelect: () => {} },
        ],
      }),
    );
  }
  const { container } = mount(Harness);

  // AgentSelect keeps highlighted second item after parent re-render
  const selectTrigger = container.querySelector(".av-ui-select-trigger");
  act(() => selectTrigger.click());
  act(() => {
    selectTrigger.dispatchEvent(new window.KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
  });
  act(() => rerenderParent());
  const selectOptions = container.querySelectorAll('[role="option"]');
  assert.equal(selectOptions[1].getAttribute("data-highlighted"), "true");

  // Close select so menu tests run cleanly
  act(() => {
    document.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  });

  // AgentDropdownMenu preserves active item on re-render and restores focus to trigger on Escape
  const menuTrigger = container.querySelector(".menu-trig");
  act(() => menuTrigger.click());
  const menu = container.querySelector('[role="menu"]');
  act(() => {
    menu.dispatchEvent(new window.KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
  });
  const beta = container.querySelectorAll('[role="menuitem"]')[1];
  assert.equal(document.activeElement, beta);
  act(() => rerenderParent());
  assert.equal(document.activeElement, beta);
  act(() => {
    document.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  });
  assert.equal(container.querySelector('[role="menu"]'), null);
  assert.equal(document.activeElement, menuTrigger);
});

test("AgentRadioGroup and AgentTabs keep one enabled item tabbable when value is missing or disabled", () => {
  function Harness() {
    return React.createElement(
      "div",
      null,
      React.createElement(AgentRadioGroup, {
        label: "Target",
        value: "disabled-opt",
        options: [
          { value: "disabled-opt", label: "Disabled", disabled: true },
          { value: "opt-a", label: "Option A" },
          { value: "opt-b", label: "Option B" },
        ],
        onChange: () => {},
      }),
      React.createElement(AgentTabs, {
        value: "missing",
        items: [
          { id: "t1", label: "Disabled", disabled: true },
          { id: "t2", label: "General" },
          { id: "t3", label: "Advanced" },
        ],
      }),
    );
  }
  const { container } = mount(Harness);
  const radios = container.querySelectorAll('[role="radio"]');
  assert.equal(radios[0].getAttribute("tabindex"), "-1");
  assert.equal(radios[1].getAttribute("tabindex"), "0");
  assert.equal(radios[2].getAttribute("tabindex"), "-1");

  const tabs = container.querySelectorAll('[role="tab"]');
  assert.equal(tabs[0].getAttribute("tabindex"), "-1");
  assert.equal(tabs[1].getAttribute("tabindex"), "0");
  assert.equal(tabs[2].getAttribute("tabindex"), "-1");
});

test("AgentToastProvider clears old timer when updating same toast id to durationMs 0", async () => {
  function Harness() {
    const { toast } = useAgentToast();
    return React.createElement(
      "div",
      null,
      React.createElement(
        "button",
        {
          type: "button",
          className: "fire-timed",
          onClick: () => toast({ id: "job", title: "Running", durationMs: 40 }),
        },
        "Timed",
      ),
      React.createElement(
        "button",
        {
          type: "button",
          className: "fire-persist",
          onClick: () => toast({ id: "job", title: "Needs review", durationMs: 0 }),
        },
        "Persist",
      ),
    );
  }
  const { container } = mount(() => React.createElement(AgentToastProvider, null, React.createElement(Harness)));
  act(() => container.querySelector(".fire-timed").click());
  act(() => container.querySelector(".fire-persist").click());
  await new Promise((r) => setTimeout(r, 80));
  assert.match(container.querySelector('[role="status"]').textContent, /Needs review/);
});

test("AgentTooltip attaches aria-describedby directly to the child control", () => {
  function Harness() {
    return React.createElement(
      AgentTooltip,
      { content: "Save file" },
      React.createElement("button", { type: "button", className: "tip-target" }, "Save"),
    );
  }
  const { container } = mount(Harness);
  const wrap = container.querySelector(".av-nav-tooltip-wrap");
  const btn = container.querySelector(".tip-target");
  act(() => {
    btn.dispatchEvent(new window.FocusEvent("focusin", { bubbles: true }));
  });
  const tip = container.querySelector('[role="tooltip"]');
  assert.ok(tip);
  assert.equal(wrap.getAttribute("aria-describedby"), null);
  assert.equal(btn.getAttribute("aria-describedby"), tip.id);
});

test("AgentAppShell dccMode and mobile drawer focus trap/restore + standalone CSS isolation", () => {
  const prevWidth = window.innerWidth;
  Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: 380 });
  try {
    function Harness() {
      return React.createElement(
        AgentAppShell,
        {
          title: "DCC Tool",
          dccMode: true,
          navItems: [
            { id: "home", label: "Home", icon: "H", active: true, mobileTab: true, onClick: () => {} },
            { id: "cfg", label: "Settings", icon: "S", mobileTab: true, onClick: () => {} },
          ],
        },
        React.createElement(AgentDropZone, { title: "Drop", onFiles: () => {} }),
      );
    }
    const { container } = mount(Harness);
    assert.equal(container.querySelector(".av-shell").getAttribute("data-form-factor"), "dcc-dock");
    assert.ok(container.querySelector(".av-shell-sr-only"));
    assert.ok(container.querySelector(".av-shell-dropzone-btn"));

    const menuBtn = container.querySelector(".av-shell-mobile-menu-btn");
    menuBtn.focus();
    act(() => menuBtn.click());
    const drawer = container.querySelector(".av-shell-mobile-drawer");
    assert.ok(drawer);
    assert.equal(document.activeElement, drawer);

    // Tab trap cycles inside drawer
    const closeBtn = drawer.querySelector(".av-shell-mobile-drawer-close");
    const navItems = drawer.querySelectorAll(".av-shell-mobile-drawer-item");
    const lastBtn = navItems[navItems.length - 1];
    lastBtn.focus();
    act(() => {
      document.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true }));
    });
    assert.equal(document.activeElement, closeBtn);

    // Escape closes and restores focus to trigger
    act(() => {
      document.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    assert.equal(container.querySelector(".av-shell-mobile-drawer"), null);
    assert.equal(document.activeElement, menuBtn);

    // Standalone CSS contracts
    const appShellCss = readFileSync(new URL("../src/app-shell.css", import.meta.url), "utf8");
    assert.match(appShellCss, /\.av-shell\[data-form-factor="dcc-dock"\]\s+\.av-shell-bottom-nav\s*\{\s*display:\s*none;/);
    assert.match(appShellCss, /\.av-shell-sr-only\s*\{/);
    assert.match(appShellCss, /\.av-shell-dropzone-btn\s*\{/);
    const primitivesCss = readFileSync(new URL("../src/ui-primitives.css", import.meta.url), "utf8");
    assert.match(primitivesCss, /@keyframes av-ui-indeterminate/);
    assert.doesNotMatch(primitivesCss, /av-agent-browser-indeterminate/);
  } finally {
    Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: prevWidth });
  }
});
