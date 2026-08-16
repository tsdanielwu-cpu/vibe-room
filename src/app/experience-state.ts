import type { ExpressionState, ExpressionThresholds } from '../config/experience-config';
import { expressionThresholds } from '../config/experience-config';

export interface ExpressionObservation {
  timestamp: number;
  tracked: boolean;
  smile: number;
  jawOpen: number;
}

export interface ExpressionSnapshot {
  state: ExpressionState;
  calibrated: boolean;
  calibrationProgress: number;
  smileScore: number;
  laughScore: number;
}

export class ExperienceStateMachine {
  private state: ExpressionState = 'neutral';
  private calibrationStart: number | null = null;
  private baselineSmile = 0;
  private baselineJaw = 0;
  private samples = 0;
  private smoothSmile = 0;
  private smoothJaw = 0;
  private candidate: ExpressionState = 'neutral';
  private candidateSince = 0;
  private lastTrackedAt = 0;

  constructor(private readonly thresholds: ExpressionThresholds = expressionThresholds) {}

  update(observation: ExpressionObservation): ExpressionSnapshot {
    const { timestamp, tracked } = observation;
    if (this.calibrationStart === null) this.calibrationStart = timestamp;

    if (tracked) {
      this.lastTrackedAt = timestamp;
      const alpha = this.samples === 0 ? 1 : 0.24;
      this.smoothSmile += (observation.smile - this.smoothSmile) * alpha;
      this.smoothJaw += (observation.jawOpen - this.smoothJaw) * alpha;
    }

    const calibrationElapsed = timestamp - this.calibrationStart;
    const calibrated = calibrationElapsed >= this.thresholds.calibrationMs;
    if (!calibrated && tracked) {
      this.samples += 1;
      this.baselineSmile += (this.smoothSmile - this.baselineSmile) / this.samples;
      this.baselineJaw += (this.smoothJaw - this.baselineJaw) / this.samples;
    }

    const smileDelta = Math.max(0, this.smoothSmile - this.baselineSmile);
    const jawDelta = Math.max(0, this.smoothJaw - this.baselineJaw);
    const trackingFresh = tracked || timestamp - this.lastTrackedAt <= this.thresholds.trackingGraceMs;

    if (calibrated && trackingFresh) {
      const desired = this.desiredState(smileDelta, jawDelta);
      this.advanceCandidate(desired, timestamp);
    } else if (!trackingFresh) {
      this.advanceCandidate('neutral', timestamp);
    }

    return {
      state: this.state,
      calibrated,
      calibrationProgress: Math.min(1, calibrationElapsed / this.thresholds.calibrationMs),
      smileScore: smileDelta,
      laughScore: Math.min(1, smileDelta * 1.8 + jawDelta * 1.5),
    };
  }

  reset(): void {
    this.state = 'neutral';
    this.calibrationStart = null;
    this.baselineSmile = 0;
    this.baselineJaw = 0;
    this.samples = 0;
    this.smoothSmile = 0;
    this.smoothJaw = 0;
    this.candidate = 'neutral';
    this.candidateSince = 0;
    this.lastTrackedAt = 0;
  }

  private desiredState(smileDelta: number, jawDelta: number): ExpressionState {
    if (smileDelta >= this.thresholds.laughSmileDelta && jawDelta >= this.thresholds.laughJawDelta) return 'laugh';
    const smileThreshold = this.state === 'smile' || this.state === 'laugh'
      ? this.thresholds.smileExitDelta
      : this.thresholds.smileEnterDelta;
    return smileDelta >= smileThreshold ? 'smile' : 'neutral';
  }

  private advanceCandidate(desired: ExpressionState, timestamp: number): void {
    if (desired !== this.candidate) {
      this.candidate = desired;
      this.candidateSince = timestamp;
      return;
    }
    if (desired === this.state) return;

    const duration = timestamp - this.candidateSince;
    const required = desired === 'laugh'
      ? this.thresholds.laughEnterMs
      : desired === 'smile'
        ? this.thresholds.smileEnterMs
        : this.thresholds.smileExitMs;
    if (duration >= required) this.state = desired;
  }
}
