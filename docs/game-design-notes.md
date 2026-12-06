# Primordial game design notes

Recorded December 3, 2026. These are design notes, not a request to implement them yet.

## Physics Implementation Rules

The full rules and constants are in the README under Physics Rules. The two that matter most:

1. **One fixed step per tick.** Every physics constant is per simulation tick. Never multiply by the world clock (`state.tick`); it only drives the water currents. Scaling a spring by elapsed time made carried nutrients stiffer the longer the world ran, until they oscillated and then blew up. That was the nutrient "jumping".
2. **A state change never moves a nutrient.** On pickup, drop-off, or any other release, zero `vx`, `vy`, `ax`, and `ay` and leave `x`/`y` alone. Then make the next state's target start at that spot: the tow line starts where the gatherer grabbed the nutrient, and the delivery slide starts where it was let go.

**Example pattern for carrying a nutrient:**
```typescript
// Pickup: grab it where it touches, at rest.
nutrient.vx = nutrient.vy = nutrient.ax = nutrient.ay = 0;
nutrient.carrierId = gatherer.id;

// Each tick while carried: a spring toward a point 14 px along the tow line,
// damped relative to the carrier so the nutrient keeps pace.
nutrient.ax = (targetX - nutrient.x) * 0.02;
nutrient.vx = carrier.vx + (nutrient.vx - carrier.vx) * 0.85 + nutrient.ax;
nutrient.x += nutrient.vx;
```

## Death and nutrients

1. When a gatherer dies, play a small splatter animation that fits the microscopy aesthetic.
2. When a colony reaches zero and dies, play a more intense splatter animation that leaves behind nutrients.
3. Dead gatherers also leave behind nutrients.

## Colony labels

4. Colonies should not display a number label. Colony size and outline should convey population instead.

## Nutrients and colonies

5. When a gatherer brings a nutrient to the colony, the nutrient does not vanish. It sticks to the colony's (or vacuole's) edge where it first touches and fades there over the course of about 10 seconds until it is fully gone.
6. The colony is not a base shape with bulbous lobes attached to it. The colony is the bulbous lobes: hard-edged bulbous lobes appended to each other, with more lobes stacking on as the colony grows.
