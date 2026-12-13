# Sprite Stack Drive · PicoPako

[简体中文](./README.md) · [PicoPako](https://picopako.github.io/)

This is an immersive adaptation of the existing **Drive drift demo** in Daniel White’s sprite-stacking viewer. The original was a tool and interactive showcase, not a standalone game. The windowed viewer and editor controls are preserved. Full Space rebuilds the original coupe, lamps, kiosks and trees as stereo voxel meshes on a world-locked tabletop you can lean around. The scrolling road, drift, skid marks and exhaust use the original driving state. The camera does not chase the car.

- **Windowed:** Drive with WASD or the arrow keys, drift with Space, or use the on-screen touch buttons. Use Scene and the other tabs to explore the original viewer.
- **Full Space (hands first):** Hold a pinch on **FWD**, then move that hand sideways like a miniature remote. Release to coast. If tracking is lost, the session is interrupted or the hand source changes, open your fingers before pinching again. The throttle does not resume from a held pinch. Pinch **LEFT**, **RIGHT**, or **DRIFT** to turn or drift with throttle. For **MAP** and **EXIT**, point at a button and pinch. A deliberate hand ray takes priority; head aim and system transient selection are also supported. The WebXR gaze mode is treated as head aim, not eye tracking. Head aim at **EXIT** for 1.25 seconds works without a pinch. Thumbsticks and triggers are a fallback when no valid hand tracking is present. State is preserved when leaving Full Space.
- **90 Hz target:** If WebXR offers 90 Hz, the game requests it; actual headset frame rate is unverified. Select **Performance** before entering Full Space for a smaller requested framebuffer (0.68 vs 0.85, runtime-dependent). On exit the page shows visible-session XR callback rate, P95 and the number of intervals ≥50 ms, excluding pauses. No telemetry.
- **Run:** Serve the directory on HTTPS or run `python3 -m http.server 8080` and open localhost. No build, CDN or remote scripts. Relative URLs work on GitHub Pages project sites.
- **Verification:** `node tests/smoke.cjs` runs a stubbed DOM/Canvas/WebXR smoke test for acceleration, per-eye voxel geometry, pinch hysteresis, lateral hand steering, tracking-loss release, map switching and exit recovery. Desktop Chromium and a 390px touch layout were checked, along with mocked XR stereo submission in Chromium. PICO Space Pro hardware testing is pending; these tests cannot establish actual hand tracking, frame rate or comfort.

![Spatial diorama rendered in Chromium with a mocked XR session; not a headset capture](./docs/spatial-preview.png)

[Windowed desktop screenshot](./docs/preview.png)

## Credits and license

Thanks to **Daniel White** for [sprite-stacking](https://github.com/danielwh2/sprite-stacking) and its [original viewer / Drive demo](https://github.com/danielwh2/sprite-stacking/blob/4293acec55c96c79c74c641f3bde5e8e6d07bf4c/skills/sprite-stacking/scripts/viewer.html). Adapted from revision `4293acec55c96c79c74c641f3bde5e8e6d07bf4c` with the original [MIT notice](./LICENSE). The original viewer generates the car and scene procedurally; this port does not use external images, audio, or video. Thanks to [@jev_chat](https://x.com/jev_chat/status/2131549854115811765) for curating the collection.
