import { test } from "node:test";
import assert from "node:assert/strict";
import { scenarios } from "./scenarios.ts";
import { runCommand } from "./simulator.ts";
for (const s of scenarios) {
  test(`${s.id}: inspection cannot complete a task`, () => {
    let state = { fixed: false, applied: false };
    for (const cmd of Object.keys(s.inspect))
      state = runCommand(s, state, cmd).state;
    assert.deepEqual(state, { fixed: false, applied: false });
  });
  test(`${s.id}: documented solution completes task`, () => {
    let state = { fixed: false, applied: false };
    for (const cmd of s.solution) state = runCommand(s, state, cmd).state;
    assert.deepEqual(state, { fixed: true, applied: true });
  });
  test(`${s.id}: unsupported shell commands have no effect`, () => {
    const r = runCommand(s, { fixed: false, applied: false }, "rm -rf /");
    assert.equal(r.state.fixed, false);
    assert.match(r.output, /не поддерживается/);
  });
}
