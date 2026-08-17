import { describe, expect, it } from 'vitest';
import { ExperienceStateMachine } from '../src/app/experience-state';
import type { ExpressionThresholds } from '../src/config/experience-config';
import { expressionThresholds } from '../src/config/experience-config';

const thresholds: ExpressionThresholds = {
  calibrationMs: 100,
  smileEnterDelta: 0.18,
  smileExitDelta: 0.1,
  laughSmileDelta: 0.25,
  laughJawDelta: 0.16,
  smileEnterMs: 40,
  smileExitMs: 50,
  laughEnterMs: 30,
  trackingGraceMs: 20,
};

const updateRepeated = (machine: ExperienceStateMachine, start: number, count: number, smile: number, jawOpen: number) => {
  let result;
  for (let index = 0; index < count; index += 1) result = machine.update({ timestamp: start + index * 20, tracked: true, smile, jawOpen });
  return result!;
};

describe('ExperienceStateMachine', () => {
  it('uses the confirmed natural-sensitive default thresholds', () => {
    expect(expressionThresholds).toMatchObject({
      smileEnterDelta: 0.085,
      smileExitDelta: 0.04,
      laughSmileDelta: 0.145,
      laughJawDelta: 0.085,
      smileEnterMs: 160,
      smileExitMs: 380,
      laughEnterMs: 120,
    });
  });

  it('calibrates before entering an expression state', () => {
    const machine = new ExperienceStateMachine(thresholds);
    const result = updateRepeated(machine, 0, 6, 0.05, 0.03);
    expect(result.calibrated).toBe(true);
    expect(result.state).toBe('neutral');
  });

  it('enters smile after the dwell time and laugh takes priority', () => {
    const machine = new ExperienceStateMachine(thresholds);
    updateRepeated(machine, 0, 6, 0.02, 0.02);
    const smile = updateRepeated(machine, 140, 8, 0.75, 0.04);
    expect(smile.state).toBe('smile');
    const laugh = updateRepeated(machine, 320, 8, 0.9, 0.72);
    expect(laugh.state).toBe('laugh');
  });

  it('uses the longer exit dwell to prevent threshold flicker', () => {
    const machine = new ExperienceStateMachine(thresholds);
    updateRepeated(machine, 0, 6, 0.02, 0.02);
    updateRepeated(machine, 140, 8, 0.8, 0.02);
    const briefDip = machine.update({ timestamp: 320, tracked: true, smile: 0, jawOpen: 0 });
    expect(briefDip.state).toBe('smile');
    const neutral = updateRepeated(machine, 340, 12, 0, 0);
    expect(neutral.state).toBe('neutral');
  });

  it('does not treat an open jaw without a smile as laughter', () => {
    const machine = new ExperienceStateMachine(thresholds);
    updateRepeated(machine, 0, 6, 0.02, 0.02);
    const openJaw = updateRepeated(machine, 140, 12, 0.03, 0.9);
    expect(openJaw.state).toBe('neutral');
  });
});
