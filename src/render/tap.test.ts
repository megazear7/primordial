import { describe, expect, it } from 'vitest';
import { TapDetector } from './tap';

function clock(start = 0) {
  let t = start;
  return { now: () => t, advance: (ms: number) => (t += ms) };
}

describe('TapDetector', () => {
  it('counts a quick still tap', () => {
    const c = clock();
    const tap = new TapDetector(c.now);
    expect(tap.push({ kind: 'down', x: 100, y: 100 })).toBe(false);
    expect(tap.push({ kind: 'up', x: 102, y: 101 })).toBe(true);
  });

  it('rejects movement over 10 px', () => {
    const c = clock();
    const tap = new TapDetector(c.now);
    tap.push({ kind: 'down', x: 100, y: 100 });
    tap.push({ kind: 'move', x: 120, y: 100 });
    expect(tap.push({ kind: 'up', x: 120, y: 100 })).toBe(false);
  });

  it('accepts movement of exactly 10 px', () => {
    const c = clock();
    const tap = new TapDetector(c.now);
    tap.push({ kind: 'down', x: 100, y: 100 });
    expect(tap.push({ kind: 'up', x: 110, y: 100 })).toBe(true);
  });

  it('rejects a press held 300 ms or longer', () => {
    const c = clock();
    const tap = new TapDetector(c.now);
    tap.push({ kind: 'down', x: 100, y: 100 });
    c.advance(299);
    expect(tap.push({ kind: 'up', x: 100, y: 100 })).toBe(true);
    tap.push({ kind: 'down', x: 100, y: 100 });
    c.advance(300);
    expect(tap.push({ kind: 'up', x: 100, y: 100 })).toBe(false);
  });

  it('rejects a tap cancelled by a second pointer', () => {
    const c = clock();
    const tap = new TapDetector(c.now);
    tap.push({ kind: 'down', x: 100, y: 100 });
    tap.push({ kind: 'extra' });
    tap.push({ kind: 'up', x: 100, y: 100 });
    expect(tap.push({ kind: 'up', x: 100, y: 100 })).toBe(false);
  });

  it('allows a tap again after a cancelled gesture ends', () => {
    const c = clock();
    const tap = new TapDetector(c.now);
    tap.push({ kind: 'down', x: 100, y: 100 });
    tap.push({ kind: 'extra' });
    tap.push({ kind: 'up', x: 100, y: 100 });
    tap.push({ kind: 'down', x: 50, y: 50 });
    expect(tap.push({ kind: 'up', x: 50, y: 50 })).toBe(true);
  });

  it('ignores release without a press and cancel', () => {
    const tap = new TapDetector(clock().now);
    expect(tap.push({ kind: 'up', x: 0, y: 0 })).toBe(false);
    tap.push({ kind: 'down', x: 0, y: 0 });
    tap.push({ kind: 'cancel' });
    expect(tap.push({ kind: 'up', x: 0, y: 0 })).toBe(false);
  });
});