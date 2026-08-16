export type ExpressionState = 'neutral' | 'smile' | 'laugh';

export interface ExpressionThresholds {
  calibrationMs: number;
  smileEnterDelta: number;
  smileExitDelta: number;
  laughSmileDelta: number;
  laughJawDelta: number;
  smileEnterMs: number;
  smileExitMs: number;
  laughEnterMs: number;
  trackingGraceMs: number;
}

export const expressionThresholds: ExpressionThresholds = {
  calibrationMs: 2_000,
  smileEnterDelta: 0.18,
  smileExitDelta: 0.1,
  laughSmileDelta: 0.25,
  laughJawDelta: 0.16,
  smileEnterMs: 280,
  smileExitMs: 450,
  laughEnterMs: 180,
  trackingGraceMs: 300,
};

export const visionConfig = {
  targetIntervalMs: 56,
  faceModelPath: '/models/face_landmarker.task',
  poseModelPath: '/models/pose_landmarker_lite.task',
} as const;
