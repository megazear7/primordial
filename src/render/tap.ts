export interface TapThresholds {
  maxMove: number;
  maxDuration: number;
}

const DEFAULT_THRESHOLDS: TapThresholds = { maxMove: 10, maxDuration: 300 };

export type TapEventKind = 'down' | 'move' | 'up' | 'cancel' | 'extra';

export interface TapEvent {
  kind: TapEventKind;
  x?: number;
  y?: number;
}

/**
 * Counts a pointer interaction as a tap/click only when the pointer moved at most
 * maxMove screen px, stayed down less than maxDuration ms, and was never a
 * multi-touch gesture (a second pointer going down cancels the tap for good).
 */
export class TapDetector {
  private thresholds: TapThresholds;
  private pressX = 0;
  private pressY = 0;
  private pressTime = 0;
  private pressed = false;
  private multi = false;
  private now: () => number;

  constructor(now: () => number, thresholds: Partial<TapThresholds> = {}) {
    this.now = now;
    this.thresholds = { ...DEFAULT_THRESHOLDS, ...thresholds };
  }

  push(event: TapEvent): boolean {
    switch (event.kind) {
      case 'down': {
        this.multi = false;
        this.pressed = true;
        this.pressX = event.x ?? 0;
        this.pressY = event.y ?? 0;
        this.pressTime = this.now();
        return false;
      }
      case 'move': {
        if (!this.pressed) return false;
        const moved = Math.hypot((event.x ?? 0) - this.pressX, (event.y ?? 0) - this.pressY);
        if (moved > this.thresholds.maxMove) this.pressed = false;
        return false;
      }
      case 'up': {
        if (!this.pressed) return false;
        this.pressed = false;
        if (this.multi) return false;
        const moved = Math.hypot((event.x ?? 0) - this.pressX, (event.y ?? 0) - this.pressY);
        return moved <= this.thresholds.maxMove && this.now() - this.pressTime < this.thresholds.maxDuration;
      }
      case 'cancel': {
        this.pressed = false;
        return false;
      }
      case 'extra': {
        this.multi = true;
        this.pressed = false;
        return false;
      }
    }
  }
}