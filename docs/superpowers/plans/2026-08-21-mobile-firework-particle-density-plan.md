# 手机端烟花粒子密度下调实施计划

1. 在烟花配置测试中先加入桌面端不变、手机端粒子数量为 60%、风格参数不变的失败用例。
2. 为烟花配置增加 `desktop | mobile` 运行环境参数，仅对手机端 `maxParticles`、`shellParticles`、`emberParticles` 应用 `0.6` 倍率。
3. 将现有一次性 `mobileLike` 判断传入 `EffectRenderer` 和 `FireworksSystem`，避免逐帧设备判断。
4. 运行烟花配置专项测试、类型检查、全量测试和生产构建。
5. 检查构建体积与代码热路径，确认没有新增逐帧分支、资源或视觉削减。
6. 提交代码，发布 GitHub `main`，等待 Vercel 生产部署并验证资源指纹。
