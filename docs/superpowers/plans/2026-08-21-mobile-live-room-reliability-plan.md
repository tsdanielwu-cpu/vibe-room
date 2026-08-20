# VIBEROOM 移动端可靠性修复实施计划

## 1. 测试先行

- 扩展 `tests/live-room.test.tsx`，覆盖紧凑状态栏、展开状态、单暂停按钮和镜头切换回调。
- 扩展 `tests/experience-state.test.ts` 与 `tests/signal-processor.test.ts`，覆盖弱微笑和三种大笑路径。
- 扩展 `tests/firework-director.test.ts`，覆盖 100ms 内首发和安全走廊失败后的爆点兜底。
- 新增 `tests/camera-controller.test.ts`，覆盖设备枚举、前后镜头切换、单镜头和失败恢复。

## 2. 摄像头控制

- 扩展 `CameraController` 的设备状态、朝向状态和切换 API。
- 在 `App` 中暂停视觉循环后切流，保留 Worker 与特效渲染器。
- 将镜像状态传给视频和合成渲染路径。

## 3. 表情与烟花

- 在观察值中保留绝对微笑与绝对张嘴信号。
- 使用相对基线和绝对值双通道判定，更新平滑系数、阈值与进入时间。
- 调整烟花导演的首次发射延迟与安全兜底，不降低粒子和 Lottie 质量。

## 4. 移动端 UI

- 校准后将追踪区折叠为单行状态栏。
- 点击展开详情，异常时强制展开。
- 将重新校准和退出移动到展开区，底部仅保留暂停或继续按钮。
- 增加镜头切换的忙碌、禁用和错误反馈。

## 5. 验证与发布

- 运行 `pnpm test`、`pnpm typecheck` 和 `pnpm build`。
- 在 390x844 与 430x932 视口检查折叠 UI 和三个调试表情状态。
- 检查控制台错误与首屏资源加载。
- 提交并推送 GitHub，等待 Vercel 自动部署后验证生产链接。
