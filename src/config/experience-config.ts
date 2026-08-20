export type ExpressionState = 'neutral' | 'smile' | 'laugh';

export interface ExpressionThresholds {
  calibrationMs: number;
  smileEnterDelta: number;
  smileExitDelta: number;
  laughSmileDelta: number;
  laughJawDelta: number;
  smileAbsoluteEnter: number;
  laughSmileAbsolute: number;
  laughJawAbsolute: number;
  laughStrongSmileAbsolute: number;
  laughStrongJawAbsolute: number;
  smileEnterMs: number;
  smileExitMs: number;
  laughEnterMs: number;
  trackingGraceMs: number;
}

export const expressionThresholds: ExpressionThresholds = {
  calibrationMs: 1_200,
  smileEnterDelta: 0.05,
  smileExitDelta: 0.025,
  laughSmileDelta: 0.08,
  laughJawDelta: 0.035,
  smileAbsoluteEnter: 0.38,
  laughSmileAbsolute: 0.3,
  laughJawAbsolute: 0.24,
  laughStrongSmileAbsolute: 0.18,
  laughStrongJawAbsolute: 0.42,
  smileEnterMs: 90,
  smileExitMs: 380,
  laughEnterMs: 70,
  trackingGraceMs: 300,
};

export const visionConfig = {
  targetIntervalMs: 56,
  faceModelPath: '/models/face_landmarker.task',
  poseModelPath: '/models/pose_landmarker_lite.task',
} as const;
