# Primordial game design notes

Recorded December 3, 2026. These are design notes, not a request to implement them yet.

## Physics Implementation Rules

**CRITICAL: All objects in the game world use acceleration-based physics only.**

1. **NEVER directly set position (x/y) or velocity (vx/vy)** - these values must be derived from physics calculations
2. **ONLY apply accelerations** - the simulation updates each frame by:
   - Adding acceleration to velocity: `vx += ax * dt`, `vy += ay * dt`
   - Applying dampening: `vx *= damping`, `vy *= damping`
   - Updating position: `x += vx`, `y += vy`
3. **All objects must follow this pattern** - nutrients, gatherers, colonies, vacuoles, etc.

**Example pattern for gathering nutrients:**
```typescript
// When a gatherer picks up a nutrient, set acceleration toward a trailing position
const angle = Math.atan2(carrier.vy, carrier.vx);
const targetX = carrier.x - Math.cos(angle) * 14;
const targetY = carrier.y - Math.sin(angle) * 14;
nutrient.ax = (targetX - nutrient.x) * 0.1;
nutrient.ay = (targetY - nutrient.y) * 0.1;
// Velocities will change from accelerations each frame, positions from velocities
```

## Death and nutrients

1. When a gatherer dies, play a small splatter animation that fits the microscopy aesthetic.
2. When a colony reaches zero and dies, play a more intense splatter animation that leaves behind nutrients.
3. Dead gatherers also leave behind nutrients.

## Colony labels

4. Colonies should not display a number label. Colony size and outline should convey population instead.

## Nutrients and colonies

5. When a gatherer brings a nutrient to the colony, the nutrient does not vanish. It starts to fade at the colony over the course of about 10 seconds until it is fully gone.
6. The colony is not a base shape with bulbous lobes attached to it. The colony is the bulbous lobes: hard-edged bulbous lobes appended to each other, with more lobes stacking on as the colony grows.
