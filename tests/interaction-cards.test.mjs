import assert from "node:assert/strict";
import test from "node:test";
import React, { act } from "react";
import { input, mount, window } from "./dom.mjs";
import {
  AGENT_APPROVAL_SCHEMA,
  readAgentPlanApproval,
  readAgentQuestionRequest,
} from "../dist/approval-model.js";
import { AgentApprovalCard } from "../dist/approval.js";
import { AgentPlanApprovalCard, AgentQuestionCard } from "../dist/interaction-cards.js";

test("approval card supports session scope and safely renders diff lines", () => {
  const decisions = [];
  const { container } = mount(AgentApprovalCard, {
    approval: { id: "apr-1", title: "Save changes", status: "pending" },
    allowSession: true,
    diff: { removed: "old <script>", added: "new value" },
    onDecide: (intent) => decisions.push(intent),
  });
  assert.equal(container.querySelector("script"), null);
  assert.equal(container.querySelectorAll(".av-agent-approval-diff-line").length, 2);
  act(() => container.querySelector('[data-scope="session"]').click());
  act(() => container.querySelector('[data-primary="true"]').click());
  assert.deepEqual(decisions, [
    { approvalId: "apr-1", decision: "approve", scope: "session" },
    { approvalId: "apr-1", decision: "approve", scope: "once" },
  ]);
});

test("plan approval validates payloads and handles approve/accept-edits/revise with IME guard", () => {
  const plan = {
    schema: AGENT_APPROVAL_SCHEMA,
    id: "plan-1",
    title: "Refactor render graph",
    plan: "Update shader bindings and verify frames.",
    steps: ["Update material node", "Verify budget"],
    status: "pending",
  };
  assert.equal(readAgentPlanApproval(plan)?.id, "plan-1");
  assert.equal(readAgentPlanApproval({ ...plan, steps: [42] }), undefined);

  const decisions = [];
  const { container } = mount(AgentPlanApprovalCard, {
    approval: plan,
    onDecide: (intent) => decisions.push(intent),
  });
  act(() => container.querySelector('[data-action="accept-edits"]').click());
  assert.deepEqual(decisions[0], { approvalId: "plan-1", decision: "approve", acceptEdits: true });

  act(() => container.querySelector('[data-action="revise"]').click());
  const field = container.querySelector("input");
  input(field, "Keep frame range 101-156");
  // IME confirmation Enter must not submit
  act(() => {
    field.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Enter", keyCode: 229, bubbles: true }));
  });
  assert.equal(decisions.length, 1);

  act(() => {
    field.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Enter", keyCode: 13, bubbles: true }));
  });
  assert.deepEqual(decisions[1], {
    approvalId: "plan-1",
    decision: "revise",
    feedback: "Keep frame range 101-156",
  });
});

test("question card paginates, persists drafts across remounts, and preserves custom text", () => {
  const request = {
    id: "q-req-1",
    title: "Scene export setup",
    status: "pending",
    questions: [
      {
        id: "fmt",
        prompt: "Choose format",
        options: [{ label: "USD" }, { label: "FBX" }],
        allowCustom: true,
      },
      {
        id: "passes",
        prompt: "Select passes",
        multiple: true,
        options: [{ label: "Beauty" }, { label: "Depth" }],
      },
    ],
  };
  assert.equal(readAgentQuestionRequest(request)?.questions.length, 2);
  assert.equal(readAgentQuestionRequest({ ...request, questions: [] }), undefined);

  const submitted = [];
  const first = mount(AgentQuestionCard, { request, onSubmit: (s) => submitted.push(s) });
  const customInput = first.container.querySelector("input");
  input(customInput, "Alembic");
  // Selecting a preset clears `own` without wiping the typed custom text
  act(() => first.container.querySelectorAll(".av-agent-question-option")[0].click());
  assert.equal(first.container.querySelector("input").value, "Alembic");
  // Advance to page 2 and pick two multi-select options
  act(() => first.container.querySelector('[data-action="next"]').click());
  assert.match(first.container.textContent, /2 \/ 2/);
  const opts = first.container.querySelectorAll(".av-agent-question-option");
  act(() => opts[0].click());
  act(() => opts[1].click());
  first.unmount();

  // Remount preserves page and draft answers
  const second = mount(AgentQuestionCard, { request, onSubmit: (s) => submitted.push(s) });
  assert.match(second.container.textContent, /2 \/ 2/);
  act(() => second.container.querySelector('[data-action="submit"]').click());
  assert.deepEqual(submitted, [{
    requestId: "q-req-1",
    answers: {
      fmt: { selected: ["USD"] },
      passes: { selected: ["Beauty", "Depth"] },
    },
  }]);
});

test("question card disables option buttons when submitting, disabled, or read-only", () => {
  const request = {
    id: "q-disabled",
    title: "Confirm preset",
    status: "pending",
    questions: [{
      id: "preset",
      prompt: "Pick preset",
      options: [{ label: "Draft" }, { label: "Final" }],
      allowCustom: true,
    }],
  };

  for (const props of [
    { request, submitting: true, onSubmit() {} },
    { request, disabled: true, onSubmit() {} },
    { request },
  ]) {
    const view = mount(AgentQuestionCard, props);
    const options = [...view.container.querySelectorAll(".av-agent-question-option")];
    assert.equal(options.length, 2);
    for (const option of options) assert.equal(option.disabled, true);
    assert.equal(view.container.querySelector("input").disabled, true);
    view.unmount();
  }
});
