import type { ExpressionSnapshot } from '../app/experience-state';
import { ExperienceStateMachine } from '../app/experience-state';

const average = (...values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

export const composeSmileSignal = (blendshapes: Record<string, number>): number => {
  const left = blendshapes.mouthSmileLeft ?? 0;
  const right = blendshapes.mouthSmileRight ?? 0;
  const cheek = average(
    blendshapes.cheekSquintLeft ?? 0,
    blendshapes.cheekSquintRight ?? 0,
  );
  return average(left, right) * 0.8 + Math.max(left, right) * 0.2 + cheek * 0.18;
};

export class SignalProcessor {
  private readonly stateMachine = new ExperienceStateMachine();

  update(blendshapes: Record<string, number>, timestamp: number, tracked: boolean): ExpressionSnapshot {
    const smile = composeSmileSignal(blendshapes);

    return this.stateMachine.update({
      timestamp,
      tracked,
      smile,
      jawOpen: blendshapes.jawOpen ?? 0,
    });
  }

  reset(): void {
    this.stateMachine.reset();
  }
}
