import type { Point2D, WedgieTemplateSpec } from '../types/vessel';
import { degToRad } from './units';

/** Default wedge-arm length for printable Wedgie-Sled templates (inches). */
export const DEFAULT_WEDGIE_ARM_LENGTH_IN = 7.5;

/**
 * Compute a 1:1 Wedgie-Sled template for an N-segment ring.
 *
 * The sled is an isoceles triangle whose apex angle equals the ring's
 * indexing (included) angle 360/N, so its base angles are exactly
 * 90° − 180/N: a segment laid flat on the sled base presents its miter
 * face to the band saw fence at the true `180/N` miter angle.
 *
 * All coordinates are in inches (1 SVG user unit = 1 inch) with the apex at
 * the origin and the sled opening downward (+y).
 */
export function calculateWedgieTemplate(
  segments: number,
  armLengthIn: number = DEFAULT_WEDGIE_ARM_LENGTH_IN,
): WedgieTemplateSpec {
  const n = Math.max(3, Math.floor(Number.isFinite(segments) ? segments : 3));
  const L =
    Number.isFinite(armLengthIn) && armLengthIn > 0 ? armLengthIn : DEFAULT_WEDGIE_ARM_LENGTH_IN;

  const miterAngleDeg = 180 / n;
  const includedAngleDeg = 360 / n;

  // Half-apex angle in radians equals the miter angle (180/N).
  const halfApexRad = degToRad(miterAngleDeg);
  const dx = L * Math.sin(halfApexRad);
  const dy = L * Math.cos(halfApexRad);

  const vertices: Point2D[] = [
    { x: -dx, y: dy }, // left base corner
    { x: dx, y: dy }, // right base corner
    { x: 0, y: 0 }, // apex
  ];

  return {
    segments: n,
    miterAngleDeg,
    includedAngleDeg,
    armLengthIn: L,
    vertices,
    boundingBox: { minX: -dx, minY: 0, width: 2 * dx, height: dy },
  };
}
