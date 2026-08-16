import type { ExpressionSnapshot } from '../app/experience-state';
import { ExperienceStateMachine } from '../app/experience-state';

const average = (...values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

export class SignalProcessor {
  private readonly stateMachine = new ExperienceStateMachine();

  update(blendshapes: Record<string, number>, timestamp: number, tracked: boolean): ExpressionSnapshot {
    const smile = average(
      blendshapes.mouthSmileLeft ?? 0,
      blendshapes.mouthSmileRight ?? 0,
    ) + average(
      blendshapes.cheekSquintLeft ?? 0,
      blendshapes.cheekSquintRight ?? 0,
    ) * 0.25;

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
