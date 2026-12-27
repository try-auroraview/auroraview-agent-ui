import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { act } from "react";
import { mount, window } from "./dom.mjs";
import {
  AgentReminderCard,
  AgentReminderList,
} from "../dist/reminder.js";
import * as rootExports from "../dist/index.js";

const SNOOZE_OPTIONS = [
  { id: "15m", label: "In 15 minutes", hint: "+15m" },
  { id: "1h", label: "In 1 hour", hint: "+1h", disabled: true },
  { id: "tomorrow", label: "Tomorrow 09:00", hint: "09:00" },
];

const DUE_REMINDER = {
  id: "rem-1",
  title: "Review Maya export rig",
  detail: "Confirm joint orientation before publishing the asset.",
  dueLabel: "Today 14:30",
  status: "due",
  snoozeOptions: SNOOZE_OPTIONS,
};

function dispatchKey(el, key) {
  act(() => {
    el.dispatchEvent(new window.KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
  });
}

test("AgentReminderCard exports from both subpath and package root", () => {
  assert.equal(rootExports.AgentReminderCard, AgentReminderCard);
  assert.equal(rootExports.AgentReminderList, AgentReminderList);
});

test("Due reminder renders details, status, and accessible done, open, and snooze actions", () => {
  const events = [];
  const { container } = mount(AgentReminderCard, {
    reminder: DUE_REMINDER,
    onDone: (item) => events.push(["done", item.id]),
    onOpen: (item) => events.push(["open", item.id]),
    onSnooze: (item, opt) => events.push(["snooze", item.id, opt.id]),
  });

  const card = container.querySelector('[data-slot="reminder-card"]');
  assert.ok(card);
  assert.equal(card.getAttribute("data-status"), "due");
  assert.match(container.textContent, /Review Maya export rig/);
  assert.match(container.textContent, /Confirm joint orientation/);
  assert.match(container.textContent, /Today 14:30/);
  assert.match(container.textContent, /Due/);

  const doneBtn = container.querySelector('[data-slot="reminder-action-done"]');
  const openBtn = container.querySelector('[data-slot="reminder-action-open"]');
  const snoozeBtn = container.querySelector('[data-slot="reminder-action-snooze"]');
  assert.ok(doneBtn?.getAttribute("aria-label")?.includes("Review Maya export rig"));
  assert.ok(openBtn?.getAttribute("aria-label")?.includes("Review Maya export rig"));
  assert.ok(snoozeBtn?.getAttribute("aria-label")?.includes("Review Maya export rig"));
  assert.equal(snoozeBtn.getAttribute("aria-haspopup"), "menu");
  assert.equal(snoozeBtn.getAttribute("aria-expanded"), "false");

  act(() => {
    doneBtn.click();
    openBtn.click();
  });
  assert.deepEqual(events, [
    ["done", "rem-1"],
    ["open", "rem-1"],
  ]);
  // Controlled component must not mutate status locally.
  assert.equal(card.getAttribute("data-status"), "due");
});

test("Optional open action is omitted when onOpen is not provided", () => {
  const { container } = mount(AgentReminderCard, {
    reminder: DUE_REMINDER,
    onDone: () => {},
    onSnooze: () => {},
  });
  assert.equal(container.querySelector('[data-slot="reminder-action-open"]'), null);
  assert.ok(container.querySelector('[data-slot="reminder-action-done"]'));
  assert.ok(container.querySelector('[data-slot="reminder-action-snooze"]'));
});

test("Snooze emits host-provided option without scheduling internally and closes menu", () => {
  const snoozed = [];
  const { container } = mount(AgentReminderCard, {
    reminder: DUE_REMINDER,
    onSnooze: (item, option) => snoozed.push({ id: item.id, option }),
  });

  const trigger = container.querySelector('[data-slot="reminder-action-snooze"]');
  act(() => trigger.click());
  assert.equal(trigger.getAttribute("aria-expanded"), "true");

  const menu = container.querySelector('[data-slot="reminder-snooze-menu"]');
  assert.ok(menu);
  assert.equal(menu.getAttribute("role"), "menu");

  const disabledOpt = container.querySelector('[data-slot="reminder-snooze-option-1h"]');
  assert.equal(disabledOpt.disabled, true);
  act(() => disabledOpt.click());
  assert.equal(snoozed.length, 0);

  const tomorrowOpt = container.querySelector('[data-slot="reminder-snooze-option-tomorrow"]');
  assert.ok(tomorrowOpt);
  act(() => tomorrowOpt.click());

  assert.equal(snoozed.length, 1);
  assert.deepEqual(snoozed[0], {
    id: "rem-1",
    option: SNOOZE_OPTIONS[2],
  });
  assert.equal(container.querySelector('[data-slot="reminder-snooze-menu"]'), null);
  assert.equal(trigger.getAttribute("aria-expanded"), "false");
  assert.equal(
    container.querySelector('[data-slot="reminder-card"]').getAttribute("data-status"),
    "due",
  );
});

test("Snooze menu supports keyboard navigation and Escape focus restore", () => {
  const { container } = mount(AgentReminderCard, {
    reminder: DUE_REMINDER,
    onSnooze: () => {},
  });

  const trigger = container.querySelector('[data-slot="reminder-action-snooze"]');
  trigger.focus();
  dispatchKey(trigger, "ArrowDown");

  const opt15 = container.querySelector('[data-slot="reminder-snooze-option-15m"]');
  const optTomorrow = container.querySelector('[data-slot="reminder-snooze-option-tomorrow"]');
  assert.equal(window.document.activeElement, opt15);

  const menu = container.querySelector('[data-slot="reminder-snooze-menu"]');
  dispatchKey(menu, "ArrowDown");
  assert.equal(window.document.activeElement, optTomorrow);

  dispatchKey(menu, "Home");
  assert.equal(window.document.activeElement, opt15);

  dispatchKey(menu, "End");
  assert.equal(window.document.activeElement, optTomorrow);

  dispatchKey(menu, "Escape");
  assert.equal(container.querySelector('[data-slot="reminder-snooze-menu"]'), null);
  assert.equal(window.document.activeElement, trigger);
});

test("Controlled snoozeOpen delegates open state to host", () => {
  const transitions = [];
  const { container, render } = mount(AgentReminderCard, {
    reminder: DUE_REMINDER,
    snoozeOpen: false,
    onSnoozeOpenChange: (next) => transitions.push(next),
    onSnooze: () => {},
  });

  assert.equal(container.querySelector('[data-slot="reminder-snooze-menu"]'), null);
  act(() => container.querySelector('[data-slot="reminder-action-snooze"]').click());
  assert.deepEqual(transitions, [true]);
  assert.equal(container.querySelector('[data-slot="reminder-snooze-menu"]'), null);

  render({
    reminder: DUE_REMINDER,
    snoozeOpen: true,
    onSnoozeOpenChange: (next) => transitions.push(next),
    onSnooze: () => {},
  });
  assert.ok(container.querySelector('[data-slot="reminder-snooze-menu"]'));
});

test("Snoozed reminder displays snoozed-until label distinctly from due", () => {
  const { container } = mount(AgentReminderCard, {
    reminder: {
      ...DUE_REMINDER,
      id: "rem-snoozed",
      status: "snoozed",
      snoozedUntilLabel: "Today 16:00",
    },
    onDone: () => {},
    onSnooze: () => {},
  });

  const card = container.querySelector('[data-slot="reminder-card"]');
  assert.equal(card.getAttribute("data-status"), "snoozed");
  const statusEl = container.querySelector('[data-slot="reminder-status"]');
  assert.equal(statusEl.getAttribute("data-status"), "snoozed");
  assert.match(statusEl.textContent, /Snoozed/);
  const untilEl = container.querySelector('[data-slot="reminder-snoozed-until"]');
  assert.ok(untilEl);
  assert.match(untilEl.textContent, /Today 16:00/);
});

test("Done reminder hides done and snooze actions while preserving optional open", () => {
  const opened = [];
  const { container } = mount(AgentReminderCard, {
    reminder: {
      ...DUE_REMINDER,
      id: "rem-done",
      status: "done",
    },
    onDone: () => {},
    onOpen: (item) => opened.push(item.id),
    onSnooze: () => {},
  });

  assert.equal(container.querySelector('[data-slot="reminder-card"]').getAttribute("data-status"), "done");
  assert.equal(container.querySelector('[data-slot="reminder-action-done"]'), null);
  assert.equal(container.querySelector('[data-slot="reminder-action-snooze"]'), null);
  const openBtn = container.querySelector('[data-slot="reminder-action-open"]');
  assert.ok(openBtn);
  act(() => openBtn.click());
  assert.deepEqual(opened, ["rem-done"]);
});

test("AgentReminderList renders compact list and empty state without navigation shell", () => {
  const { container, render } = mount(AgentReminderList, {
    reminders: [
      { id: "r1", title: "Due item", dueLabel: "Now", status: "due", snoozeOptions: SNOOZE_OPTIONS },
      { id: "r2", title: "Snoozed item", dueLabel: "10:00", status: "snoozed", snoozedUntilLabel: "11:00" },
      { id: "r3", title: "Done item", dueLabel: "Yesterday", status: "done" },
    ],
    onDone: () => {},
    onSnooze: () => {},
  });

  const list = container.querySelector('[data-slot="reminder-list"]');
  assert.equal(list.getAttribute("data-empty"), "false");
  const cards = container.querySelectorAll('[data-slot="reminder-card"]');
  assert.equal(cards.length, 3);
  assert.equal(cards[0].getAttribute("data-compact"), "true");
  assert.deepEqual(
    Array.from(cards).map((c) => c.getAttribute("data-status")),
    ["due", "snoozed", "done"],
  );

  render({
    reminders: [],
    labels: { empty: "All caught up." },
  });
  assert.equal(container.querySelector('[data-slot="reminder-list"]').getAttribute("data-empty"), "true");
  assert.match(container.textContent, /All caught up\./);
});

test("Reminder CSS supports theme tokens, distinct statuses, focus rings, and narrow container layout", () => {
  const css = readFileSync(resolve(import.meta.dirname, "../src/reminder.css"), "utf8");
  assert.match(css, /data-status="due"/);
  assert.match(css, /data-status="snoozed"/);
  assert.match(css, /data-status="done"/);
  assert.match(css, /var\(--av-agent-card-bg/);
  assert.match(css, /var\(--av-agent-text/);
  assert.match(css, /:focus-visible/);
  assert.match(css, /@container\s*\(max-width:\s*300px\)/);

  const source = readFileSync(resolve(import.meta.dirname, "../src/reminder.tsx"), "utf8");
  assert.doesNotMatch(source, /\bsetTimeout\b|\bsetInterval\b|\bDate\.now\b|\bnew Date\b/);
});
