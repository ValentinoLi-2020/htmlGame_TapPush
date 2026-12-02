import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearAllPointers,
  computeLeadStats,
  computeRollingCpm,
  createMatchState,
  handlePointerDown,
  handlePointerUp,
  PUSH_PER_TAP,
  startNewMatch,
  stepMatch,
} from './engine';

test('single-button lock blocks extra fingers until all fingers on the same side release', () => {
  const state = startNewMatch(createMatchState({ durationSec: 30, koEnabled: true }));

  // Finger 1 presses bottom side -> valid press
  const r1 = handlePointerDown(state, 'bottom', 101, 1000);
  assert.equal(r1.outcome, 'pressed');
  assert.equal(state.players.bottom.isPressed, true);
  assert.equal(state.players.bottom.validTaps, 1);
  assert.equal(state.players.bottom.blockedTaps, 0);

  // Finger 2 presses bottom side while Finger 1 is STILL down -> BLOCKED
  const r2 = handlePointerDown(state, 'bottom', 102, 1050);
  assert.equal(r2.outcome, 'blocked');
  assert.equal(state.players.bottom.isPressed, true);
  assert.equal(state.players.bottom.validTaps, 1);
  assert.equal(state.players.bottom.blockedTaps, 1);

  // Finger 1 lifts, but Finger 2 is still holding down the pad -> STILL HELD (not released!)
  const u1 = handlePointerUp(state, 'bottom', 101, 1100);
  assert.equal(u1.outcome, 'still_held');
  assert.equal(u1.remainingPointers, 1);
  assert.equal(state.players.bottom.isPressed, true);

  // Finger 3 presses while Finger 2 is still down -> STILL BLOCKED
  const r3 = handlePointerDown(state, 'bottom', 103, 1150);
  assert.equal(r3.outcome, 'blocked');
  assert.equal(state.players.bottom.validTaps, 1);
  assert.equal(state.players.bottom.blockedTaps, 2);

  // Release Finger 2 and Finger 3 -> finally RELEASED
  const u2 = handlePointerUp(state, 'bottom', 102, 1200);
  assert.equal(u2.outcome, 'still_held');
  const u3 = handlePointerUp(state, 'bottom', 103, 1220);
  assert.equal(u3.outcome, 'released');
  assert.equal(state.players.bottom.isPressed, false);

  // Next press is valid again!
  const r4 = handlePointerDown(state, 'bottom', 104, 1300);
  assert.equal(r4.outcome, 'pressed');
  assert.equal(state.players.bottom.validTaps, 2);
});

test('multi-touch across top and bottom halves operates independently', () => {
  const state = startNewMatch(createMatchState({ durationSec: 30, koEnabled: true }));

  // Top player holds finger down
  const topDown = handlePointerDown(state, 'top', 1, 1000);
  assert.equal(topDown.outcome, 'pressed');
  assert.equal(state.targetPosition, PUSH_PER_TAP);

  // While top is held, bottom taps 3 full press-release cycles
  for (let i = 0; i < 3; i++) {
    const t = 1100 + i * 100;
    const d = handlePointerDown(state, 'bottom', 20 + i, t);
    assert.equal(d.outcome, 'pressed');
    const u = handlePointerUp(state, 'bottom', 20 + i, t + 40);
    assert.equal(u.outcome, 'released');
  }

  assert.equal(state.players.top.isPressed, true);
  assert.equal(state.players.bottom.isPressed, false);
  assert.equal(state.players.top.validTaps, 1);
  assert.equal(state.players.bottom.validTaps, 3);
  assert.equal(state.targetPosition, -2 * PUSH_PER_TAP);
});

test('rolling CPM calculates taps per minute and decays cleanly after silence', () => {
  // 6 taps within 1.5s window => (6 / 1.5) * 60 = 240 CPM
  const taps = [1000, 1250, 1500, 1750, 2000, 2250];
  assert.equal(computeRollingCpm(taps, 2300, 5000), 240);

  // After 2 seconds of silence, window is empty => 0 CPM
  assert.equal(computeRollingCpm(taps, 4300, 7000), 0);
});

test('lead percentage and territory split stay mathematically aligned', () => {
  const even = computeLeadStats(0);
  assert.equal(even.leader, 'draw');
  assert.equal(even.topTerritoryPct, 50);
  assert.equal(even.bottomTerritoryPct, 50);
  assert.equal(even.leadMarginPct, 0);

  const redLead = computeLeadStats(30);
  assert.equal(redLead.leader, 'top');
  assert.equal(redLead.topTerritoryPct, 65);
  assert.equal(redLead.bottomTerritoryPct, 35);
  assert.equal(redLead.leadMarginPct, 30);

  const blueKo = computeLeadStats(-100);
  assert.equal(blueKo.leader, 'bottom');
  assert.equal(blueKo.topTerritoryPct, 0);
  assert.equal(blueKo.bottomTerritoryPct, 100);
  assert.equal(blueKo.leadMarginPct, 100);
});

test('KO triggers immediately at threshold when koEnabled is true, and timer ends match cleanly', () => {
  const koState = startNewMatch(createMatchState({ durationSec: 30, koEnabled: true }));
  let t = 1000;
  for (let i = 0; i < 25; i++) {
    stepMatch(koState, 0.04, t);
    handlePointerDown(koState, 'top', i + 1, t);
    handlePointerUp(koState, 'top', i + 1, t + 10);
    t += 40;
  }
  assert.equal(koState.phase, 'gameover');
  assert.equal(koState.result?.winner, 'top');
  assert.equal(koState.result?.reason, 'ko');
  assert.equal(koState.sessionScore.top, 1);

  // Timer finish when KO is disabled
  const timedState = startNewMatch(createMatchState({ durationSec: 2, koEnabled: false }));
  handlePointerDown(timedState, 'bottom', 1, 100);
  handlePointerUp(timedState, 'bottom', 1, 120);
  handlePointerDown(timedState, 'bottom', 2, 200);
  handlePointerUp(timedState, 'bottom', 2, 220);

  // Advance 2.05 seconds in clamped steps
  let now = 300;
  for (let step = 0; step < 45; step++) {
    stepMatch(timedState, 0.05, now);
    now += 50;
  }
  assert.equal(timedState.phase, 'gameover');
  assert.equal(timedState.result?.winner, 'bottom');
  assert.equal(timedState.result?.reason, 'timeout');
  assert.equal(timedState.result?.bottom.validTaps, 2);
  assert.equal(timedState.result?.bottom.avgCpm, 60);
  assert.ok((timedState.result?.bottom.peakCpm ?? 0) >= 60);
});

test('clearAllPointers resets stuck pointers safely', () => {
  const state = startNewMatch(createMatchState({ durationSec: 30, koEnabled: true }));
  handlePointerDown(state, 'top', 1, 100);
  handlePointerDown(state, 'bottom', 2, 100);
  assert.equal(state.players.top.isPressed, true);
  assert.equal(state.players.bottom.isPressed, true);

  clearAllPointers(state, 200);
  assert.equal(state.players.top.isPressed, false);
  assert.equal(state.players.bottom.isPressed, false);
  assert.equal(state.players.top.activePointers.size, 0);
  assert.equal(state.players.bottom.activePointers.size, 0);
});

test('countdown ticks emit for each whole second from 10 down to 1', () => {
  const state = startNewMatch(createMatchState({ durationSec: 12, koEnabled: false }));
  const ticks: number[] = [];
  let now = 0;
  for (let i = 0; i < 250; i++) {
    now += 50;
    const step = stepMatch(state, 0.05, now);
    if (step.countdownTickSec !== null) {
      ticks.push(step.countdownTickSec);
    }
    if (step.finishedByTimeout) break;
  }
  assert.deepEqual(ticks, [10, 9, 8, 7, 6, 5, 4, 3, 2, 1]);
});

test('pre-start 2-second countdown blocks false starts and transitions cleanly to playing', () => {
  const state = startNewMatch(
    createMatchState({ durationSec: 30, koEnabled: true }),
    undefined,
    true,
  );
  assert.equal(state.phase, 'countdown');
  assert.equal(state.preStartRemainingMs, 2000);

  // Early tap during countdown is blocked and does not move position or add taps
  const early = handlePointerDown(state, 'bottom', 99, 500);
  assert.equal(early.outcome, 'blocked');
  assert.equal(state.players.bottom.validTaps, 0);
  assert.equal(state.players.bottom.blockedTaps, 0);
  assert.equal(state.targetPosition, 0);

  // Step 2 seconds (40 steps * 50ms)
  let sawReadyBeep = false;
  let startedFromCountdown = false;
  let now = 500;
  for (let i = 0; i < 40; i++) {
    now += 50;
    const step = stepMatch(state, 0.05, now);
    if (step.preStartBeepStep === 1) sawReadyBeep = true;
    if (step.startedFromCountdown) startedFromCountdown = true;
  }
  assert.equal(sawReadyBeep, true);
  assert.equal(startedFromCountdown, true);
  assert.equal(state.phase, 'playing');
  assert.equal(state.remainingMs, 30000);

  // First press after whistle succeeds cleanly
  const valid = handlePointerDown(state, 'bottom', 100, now + 20);
  assert.equal(valid.outcome, 'pressed');
  assert.equal(state.players.bottom.validTaps, 1);
});
