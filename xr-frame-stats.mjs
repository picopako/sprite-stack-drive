// Feed timestamps from the existing XR render loop, once per stereo frame.
// Each instance covers one test run. There is no telemetry or separate loop.
export function createFrameStats() {
  // 0.1 ms buckets through 5 seconds; report overflow separately.
  const bins = new Uint32Array(50001);
  let previous = null, samples = 0, total = 0, max = 0, longFrames = 0, overflow = 0;

  function interrupt() { previous = null; }

  function record(now) {
    if (!Number.isFinite(now)) throw new TypeError('Expected a timestamp in milliseconds');
    const start = previous;
    previous = now;
    if (start === null || now <= start) return;
    const elapsed = now - start;
    samples++;
    total += elapsed;
    max = Math.max(max, elapsed);
    if (elapsed >= 50) longFrames++;
    const bin = Math.round(elapsed * 10);
    if (bin < bins.length) bins[bin]++;
    else overflow++;
  }

  function report() {
    let rank = Math.ceil(samples * .95);
    let p95Ms = null;
    for (let i = 0; rank > 0 && i < bins.length; i++) {
      rank -= bins[i];
      if (rank <= 0) p95Ms = i / 10;
    }
    return {
      intervals: samples, elapsedMs: total, fps: samples ? 1000 * samples / total : null,
      p95Ms, maxMs: samples ? max : null, atLeast50Ms: longFrames, overflow,
    };
  }
  return {record, interrupt, report};
}
