# 像素叠层驾驶 · Sprite Stack Drive

[English](./README.en.md) · [PicoPako](https://picopako.github.io/)

把 Daniel White 的像素叠层工具中已有的 **Drive 漂移演示** 搬进 PICO 全空间。原作是工具和交互演示，不是一款待复刻的独立游戏。网页保留了原本的窗口模式与编辑工具；全空间把原作的红色赛车、灯柱、售货机、松树等像素切片还原成可从侧面观察的立体桌面模型。赛道平移、转向、甩尾、轮胎印和尾烟沿用原驾驶状态；视点固定，不做第一人称镜头跟随。

- **窗口模式：**方向键或 WASD 驾驶，空格漂移；手机可以使用屏幕按键。切换到「Scene」等模式可查看原本的像素叠层演示。
- **全空间：**在支持 immersive WebXR 的 PICO 浏览器内按「Full Space / 全空间」。手柄可用摇杆驾驶或用扳机选控制台。支持手部关节的浏览器里，捏住「前进」再向左右移手即可单手转向，松开便收油；长捏合「左／右／漂移」也同时给油。不提供关节时使用浏览器的系统捏合选择。按「MAP 场景」更换赛道环境；按退出或把头部指向「EXIT 退出」停留约 1.25 秒返回。游戏进度在切换窗口和全空间时保留。
- **90 Hz 目标：**WebXR 支持时请求 90 Hz，真机帧率未测。进入全空间前可选「性能」请求更小的帧缓冲（0.68 对比 0.85，以运行时为准）。退出后显示有效 XR 回调频率、P95 与 ≥50 ms 次数，遮挡或暂停时间不计入，无遥测。
- **运行：**通过 HTTPS 静态托管；本地可在目录里运行 `python3 -m http.server 8080` 并访问 localhost。不依赖构建、CDN 或远程脚本。资源路径兼容 GitHub Pages 子目录。
- **验证边界：**用 `node tests/smoke.cjs` 跑模拟 DOM/Canvas/WebXR 测试，覆盖加速、立体网格提交、关节捏合防抖、横移转向、丢追踪松手、场景切换和退出恢复。桌面 Chromium 和 390 像素触屏布局已检查；Chromium 的模拟 XR 双眼提交也通过。尚未上 PICO Space Pro 真机验收，不能据此判断实际手部追踪、帧率或舒适度。

![全空间立体桌面预览，Chromium 模拟 WebXR，不是真机画面](./docs/spatial-preview.png)

[桌面浏览器窗口模式截图](./docs/preview.png)

## 致谢与许可

感谢 **Daniel White** 的 [sprite-stacking](https://github.com/danielwh2/sprite-stacking) 与其中的 [原始 viewer / Drive 演示](https://github.com/danielwh2/sprite-stacking/blob/4293acec55c96c79c74c641f3bde5e8e6d07bf4c/skills/sprite-stacking/scripts/viewer.html)。改编自 `4293acec55c96c79c74c641f3bde5e8e6d07bf4c`，依原作 [MIT 许可证](./LICENSE) 保留版权声明。车辆和场景由原 viewer 运行时生成，没有搬运外部图片、声音或视频。也感谢 [@jev_chat](https://x.com/jev_chat/status/2131549854115811765) 的项目整理。
