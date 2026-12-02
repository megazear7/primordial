export function frameTiming(elapsedSeconds: number): { dt: number; instantFps: number } {
  return {
    dt: Math.min(0.05, elapsedSeconds),
    instantFps: elapsedSeconds > 0 ? 1 / elapsedSeconds : 60,
  };
}
