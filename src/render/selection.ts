import type { ColonyState, GathererState } from '../sim/types';

export type Selectable = ColonyState | GathererState;

export function isGatherer(entity: Selectable): entity is GathererState {
  return (entity as GathererState).colonyId !== undefined;
}

export interface HitTarget {
  entity: Selectable;
  worldX: number;
  worldY: number;
  worldRadius: number;
}

/**
 * World-space radius to test against: the entity's own radius plus the tap
 * minimum expressed in world units (24 screen px ÷ zoom), so tiny gatherers
 * stay tappable when zoomed out.
 */
export function hitRadius(worldRadius: number, zoom: number, minScreenRadius: number): number {
  return worldRadius + minScreenRadius / zoom;
}

/**
 * Finds the entity under a tap given in world coordinates. An entity is hit when
 * its screen-pixel distance from the tap to its center is at most
 * max(worldRadius × zoom, 24). Gatherers beat colonies; among the same kind,
 * the nearest wins.
 */
export function hitTest(
  targets: readonly HitTarget[],
  worldPointX: number,
  worldPointY: number,
  minScreenRadius = 24,
  zoom = 1,
): Selectable | null {
  let best: Selectable | null = null;
  let bestIsGatherer = false;
  let bestDistance = Infinity;
  for (const target of targets) {
    const gatherer = isGatherer(target.entity);
    const d = Math.hypot(target.worldX - worldPointX, target.worldY - worldPointY);
    if (d > hitRadius(target.worldRadius, zoom, minScreenRadius)) continue;
    const better =
      best === null ||
      (gatherer && !bestIsGatherer) ||
      (gatherer === bestIsGatherer && d < bestDistance);
    if (better) {
      best = target.entity;
      bestIsGatherer = gatherer;
      bestDistance = d;
    }
  }
  return best;
}