import type { MultiRingPatternOptions, PatternPreset, RingConfig } from '../types/vessel';

/** Width (in segments) of each color stripe produced by the presets. */
const DEFAULT_BAND_WIDTH = 2;

function positiveWrap(value: number, period: number): number {
  return ((value % period) + period) % period;
}

function stripeMask(position: number, bandWidth: number): boolean {
  return Math.floor(position / bandWidth) % 2 === 0;
}

/** Triangle wave over ring rows: 0, 1, 2, 1, 0, 1, 2, 1 … (period 4). */
function bounceRow(row: number): number {
  return 2 - Math.abs(2 - positiveWrap(row, 4));
}

/**
 * Expand a compact cycling pattern into exactly `segments` per-segment entries.
 * Empty / invalid patterns fall back to `fallbackSpeciesId`.
 */
export function normalizePattern(
  pattern: string[],
  segments: number,
  fallbackSpeciesId = 'maple',
): string[] {
  const n = Math.max(1, Math.round(Number.isFinite(segments) ? segments : 1));
  const usable = Array.isArray(pattern)
    ? pattern.filter((id) => typeof id === 'string' && id.length > 0)
    : [];
  const source = usable.length > 0 ? usable : [fallbackSpeciesId || 'maple'];
  const out: string[] = [];
  for (let i = 0; i < n; i++) {
    out.push(source[i % source.length]!);
  }
  return out;
}

/**
 * Paint a single wedge of a ring's per-segment pattern. The pattern is first
 * normalized to `segments` entries, then the wedge at `index` receives
 * `speciesId`. Never mutates the input; out-of-range indices are ignored.
 */
export function paintSegmentAt(
  pattern: string[],
  segments: number,
  index: number,
  speciesId: string,
): string[] {
  const n = Math.max(1, Math.round(Number.isFinite(segments) ? segments : 1));
  const brush = typeof speciesId === 'string' && speciesId.length > 0 ? speciesId : 'maple';
  const next = normalizePattern(pattern, n, brush);
  if (index >= 0 && index < n) {
    next[index] = brush;
  }
  return next;
}

function patternPositionAt(
  preset: PatternPreset,
  i: number,
  k: number,
  n: number,
  step: number,
  band: number,
): number {
  switch (preset) {
    case 'spiral':
      return i + k * step;
    case 'zigzag':
      // Diagonal ramp whose direction bounces every row → vertical zigzag.
      return i + bounceRow(k) * step;
    case 'chevron': {
      const shifted = positiveWrap(i + k * step, n);
      return Math.abs(shifted - n / 2);
    }
    case 'diamond': {
      // Chevron rows alternate a half-period phase shift → diamonds between rows.
      const phaseShift = k % 2 === 0 ? 0 : band;
      const shifted = positiveWrap(i + k * step + phaseShift, n);
      return Math.abs(shifted - n / 2);
    }
  }
}

/**
 * Generate per-segment species patterns for a multi-ring feature band.
 *
 * Returns a map of `ringId -> string[]` (one entry per segment). Only
 * non-base-disk rings appear in the output. Rings outside the
 * [startRingIndex, endRingIndex] range are included only when a
 * `backgroundSpeciesId` is provided (solid field fill), leaving everything
 * else untouched.
 */
export function generateMultiRingPattern(
  rings: RingConfig[],
  options: MultiRingPatternOptions,
): Record<string, string[]> {
  const updates: Record<string, string[]> = {};
  if (!Array.isArray(rings) || rings.length === 0) return updates;

  const lo = Math.min(options.startRingIndex, options.endRingIndex);
  const hi = Math.max(options.startRingIndex, options.endRingIndex);
  const primary =
    typeof options.primarySpeciesId === 'string' && options.primarySpeciesId.length > 0
      ? options.primarySpeciesId
      : 'maple';
  const accent =
    typeof options.accentSpeciesId === 'string' && options.accentSpeciesId.length > 0
      ? options.accentSpeciesId
      : primary;
  const background =
    typeof options.backgroundSpeciesId === 'string' && options.backgroundSpeciesId.length > 0
      ? options.backgroundSpeciesId
      : null;
  const step =
    typeof options.stepPerRing === 'number' && Number.isFinite(options.stepPerRing)
      ? Math.round(options.stepPerRing)
      : 1;
  const band = DEFAULT_BAND_WIDTH;

  let k = 0;
  for (const ring of rings) {
    if (ring.isBaseDisk) continue;
    const n = Math.max(3, Math.round(ring.segments));
    const inScope = ring.index >= lo && ring.index <= hi;

    if (!inScope) {
      if (background) {
        updates[ring.id] = normalizePattern([background], n);
      }
      continue;
    }

    const pattern: string[] = [];
    for (let i = 0; i < n; i++) {
      const position = patternPositionAt(options.preset, i, k, n, step, band);
      pattern.push(stripeMask(position, band) ? primary : accent);
    }
    updates[ring.id] = pattern;
    k += 1;
  }

  return updates;
}
