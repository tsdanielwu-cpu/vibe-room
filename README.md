# VIBEROOM AR Live Demo

一个完全在浏览器本地运行的 AR 互动直播间原型：

- 微笑持续触发密集环境雨丝与实时摄像头折射的镜头水滴
- 大笑持续触发烟花
- 雨滴与烟花粒子会和头部、肩膀、手臂及身体分割轮廓发生碰撞
- 摄像头画面与识别结果不会上传
- 首屏使用 MagicRings 动态背景，设置面板使用 OptionWheel 强度选择器

## 本地启动

要求 Node.js 20+ 与 pnpm。

```bash
pnpm install
pnpm dev
```

然后在桌面 Chrome 打开 [http://localhost:5173](http://localhost:5173)。允许摄像头权限后，把头部与上半身保持在画面内，先自然表情约 2 秒完成校准。

## 无摄像头调试

打开 [http://localhost:5173/?debug=1](http://localhost:5173/?debug=1)，点击“无摄像头调试”。可用 `neutral`、`smile`、`laugh` 按钮验证视觉特效和设置交互；雨效会使用内置的暗调雨夜测试背景来展示水滴折射。

## 验证与构建

```bash
pnpm run typecheck
pnpm test
pnpm build
pnpm preview
```

生产环境部署时必须使用 HTTPS，否则移动浏览器通常不会开放摄像头权限。MediaPipe 的面部、姿态模型放在 `public/models`，WASM 运行时由 Vite 打包并生成带哈希的静态资源。

## 技术结构

- React + TypeScript + Vite
- MediaPipe Tasks Vision：Face Landmarker、Pose Landmarker、Blendshapes 与人体分割
- Web Worker：隔离视觉推理
- Three.js：雨幕、烟花与粒子动画
- 自定义碰撞场：头部胶囊体、姿态骨骼胶囊体和低分辨率人体轮廓

阈值、校准时间和推理频率集中在 `src/config/experience-config.ts`；粒子质量预设位于 `src/config/quality-presets.ts`。
