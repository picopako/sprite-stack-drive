# 像素叠层驾驶 · Sprite Stack Drive

[English](./README.en.md) · [PicoPako](https://picopako.github.io/)

把 Daniel White 的像素叠层工具中已有的 **Drive 漂移演示** 搬进 PICO 全空间。原作是工具和交互演示，不是一款待复刻的独立游戏。网页保留了原本的窗口模式与编辑工具；全空间把原作的红色赛车、灯柱、售货机、松树等像素切片还原成可从侧面观察的立体桌面模型。赛道平移、转向、甩尾、轮胎印和尾烟沿用原驾驶状态；视点固定，不做第一人称镜头跟随。

- **窗口模式：**方向键或 WASD 驾驶，空格漂移；手机可以使用屏幕按键。切换到「Scene」等模式可查看原本的像素叠层演示。
- **全空间（手势优先）：**捏住「前进」再左右移动同一只手，就像用微型遥控器转向；松手收油。追踪丢失、遮挡或换手后，先松开再捏合，不会自动恢复油门。捏住「左／右／漂移」也会同时给油。用手指向按钮时，以手的指向为准。如果手没有指向按钮，可用头部瞄准后捏合；也支持系统提供的临时选中事件。WebXR 的 gaze 射线用于头部瞄准，不是眼动追踪。头部持续瞄准「退出」约 1.25 秒也可退出。有效手部追踪优先，手柄摇杆和扳机只作备用，返回窗口保留驾驶状态。
- **90 Hz 目标：**WebXR 支持时请求 90 Hz，真机帧率未测。进入全空间前可选「性能」请求更小的帧缓冲（0.68 对比 0.85，以运行时为准）。退出后显示有效 XR 回调频率、P95 与 ≥50 ms 次数，遮挡或暂停时间不计入，无遥测。
- **运行：**通过 HTTPS 静态托管；本地可在目录里运行 `python3 -m http.server 8080` 并访问 localhost。不依赖构建、CDN 或远程脚本。资源路径兼容 GitHub Pages 子目录。
- **验证边界：**用 `node tests/smoke.cjs` 跑模拟 DOM/Canvas/WebXR 测试，覆盖加速、立体网格提交、关节捏合防抖、横移转向、丢追踪松手、场景切换和退出恢复。桌面 Chromium 和 390 像素触屏布局已检查；Chromium 的模拟 XR 双眼提交也通过。尚未上 PICO Space Pro 真机验收，不能据此判断实际手部追踪、帧率或舒适度。

![全空间立体桌面预览，Chromium 模拟 WebXR，不是真机画面](./docs/spatial-preview.png)

[桌面浏览器窗口模式截图](./docs/preview.png)

## 致谢与许可

感谢 **Daniel White** 的 [sprite-stacking](https://github.com/danielwh2/sprite-stacking) 与其中的 [原始 viewer / Drive 演示](https://github.com/danielwh2/sprite-stacking/blob/4293acec55c96c79c74c641f3bde5e8e6d07bf4c/skills/sprite-stacking/scripts/viewer.html)。改编自 `4293acec55c96c79c74c641f3bde5e8e6d07bf4c`，依原作 [MIT 许可证](./LICENSE) 保留版权声明。车辆和场景由原 viewer 运行时生成，没有搬运外部图片、声音或视频。也感谢 [@jev_chat](https://x.com/jev_chat/status/2131549854115811765) 的项目整理。
