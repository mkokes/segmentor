import type {
  LaminationConfig,
  LaminationLayer,
  LaminationPreset,
  LaminationPreviewCell,
  LaminationPreviewGeometry,
  LaminationResult,
  Point2D,
  ShopSettings,
} from '../types/vessel';
import { degToRad } from './units';

/** Hard clamps applied to every lamination configuration. */
export const LAMINATION_LIMITS = {
  minRingHeight: 0.25,
  minStripThickness: 0.03,
  minAccentThickness: 0.02,
  minSliceAngleDeg: 15,
  maxSliceAngleDeg: 75,
} as const;

function finiteOr(value: number, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function buildLayerStack(
  preset: LaminationPreset,
  primaryId: string,
  accentId: string,
  tertiaryId: string,
  stripThickness: number,
  accentThickness: number,
  width: number,
): LaminationLayer[] {
  const layer = (speciesId: string, role: LaminationLayer['role'], thickness: number) => ({
    speciesId,
    role,
    width,
    thickness,
  });

  switch (preset) {
    case 'chevron':
      // Mirrored pairs: thick primary plates separated by thin accent lines.
      return [
        layer(primaryId, 'primary', stripThickness),
        layer(accentId, 'accent', accentThickness),
        layer(primaryId, 'primary', stripThickness),
        layer(accentId, 'accent', accentThickness),
      ];
    case 'tumbling-block':
      return [
        layer(primaryId, 'primary', stripThickness),
        layer(accentId, 'accent', accentThickness),
        layer(tertiaryId, 'tertiary', accentThickness),
        layer(primaryId, 'primary', stripThickness),
        layer(accentId, 'accent', accentThickness),
      ];
    case 'celtic-knot':
      // Thin-thick-thin sandwich repeated around a second thick core.
      return [
        layer(accentId, 'accent', accentThickness),
        layer(primaryId, 'primary', stripThickness),
        layer(accentId, 'accent', accentThickness),
        layer(tertiaryId, 'tertiary', accentThickness),
        layer(accentId, 'accent', accentThickness),
        layer(primaryId, 'primary', stripThickness),
        layer(accentId, 'accent', accentThickness),
      ];
  }
}

function chevronFace(width: number, height: number, colors: string[]): LaminationPreviewCell[] {
  const cells: LaminationPreviewCell[] = [];
  const levels = 4;
  const amp = height / levels;
  const drop = amp * 0.5;
  const band = amp * 0.25;
  for (let l = 0; l < levels; l++) {
    const o = l * amp;
    const points: Point2D[] = [
      { x: 0, y: o },
      { x: width / 2, y: o + drop },
      { x: width, y: o },
      { x: width, y: o + band },
      { x: width / 2, y: o + drop + band },
      { x: 0, y: o + band },
    ];
    cells.push({ speciesId: colors[l % colors.length]!, points });
  }
  return cells;
}

function tumblingBlockFace(
  width: number,
  height: number,
  colors: string[],
): LaminationPreviewCell[] {
  const cells: LaminationPreviewCell[] = [];
  const cols = 4;
  const rows = 4;
  const cw = width / cols;
  const ch = height / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      // Rows shift by one each line so square "blocks" tumble across rows.
      const speciesId = colors[(r + c + (r % 2 === 0 ? 0 : 1)) % colors.length]!;
      const x0 = c * cw;
      const y0 = r * ch;
      cells.push({
        speciesId,
        points: [
          { x: x0, y: y0 },
          { x: x0 + cw, y: y0 },
          { x: x0 + cw, y: y0 + ch },
          { x: x0, y: y0 + ch },
        ],
      });
    }
  }
  return cells;
}

function rect(x: number, y: number, w: number, h: number): Point2D[] {
  return [
    { x, y },
    { x: x + w, y },
    { x: x + w, y: y + h },
    { x, y: y + h },
  ];
}

function celticKnotFace(width: number, height: number, colors: string[]): LaminationPreviewCell[] {
  const [primary = 'maple', accent = 'padauk', tertiary = 'walnut'] = colors;
  const cells: LaminationPreviewCell[] = [];
  const cols = 3;
  const rows = 3;
  const bar = Math.min(width / 6, height / 6);
  const cellW = width / cols;
  const cellH = height / rows;

  const xAt = (c: number) => (c + 0.5) * cellW;
  const yAt = (r: number) => (r + 0.5) * cellH;

  // Under-thread shadows first (painted below the over-runs).
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      cells.push({
        speciesId: tertiary,
        points: rect(xAt(c) - bar / 2, yAt(r) - bar / 2, bar, bar),
      });
    }
  }

  // Horizontal primary bars, split where a vertical accent bar passes over.
  for (let r = 0; r < rows; r++) {
    let cursor = 0;
    for (let c = 0; c < cols; c++) {
      if ((r + c) % 2 !== 0) continue; // vertical runs over → horizontal interrupted
      const gapX0 = xAt(c) - bar / 2;
      const gapX1 = xAt(c) + bar / 2;
      if (gapX0 > cursor) {
        cells.push({
          speciesId: primary,
          points: rect(cursor, yAt(r) - bar / 2, gapX0 - cursor, bar),
        });
      }
      cursor = gapX1;
    }
    if (cursor < width) {
      cells.push({
        speciesId: primary,
        points: rect(cursor, yAt(r) - bar / 2, width - cursor, bar),
      });
    }
  }

  // Vertical accent bars, split where a horizontal primary bar passes over.
  for (let c = 0; c < cols; c++) {
    let cursor = 0;
    for (let r = 0; r < rows; r++) {
      if ((r + c) % 2 === 0) continue; // horizontal runs over → vertical interrupted
      const gapY0 = yAt(r) - bar / 2;
      const gapY1 = yAt(r) + bar / 2;
      if (gapY0 > cursor) {
        cells.push({
          speciesId: accent,
          points: rect(xAt(c) - bar / 2, cursor, bar, gapY0 - cursor),
        });
      }
      cursor = gapY1;
    }
    if (cursor < height) {
      cells.push({
        speciesId: accent,
        points: rect(xAt(c) - bar / 2, cursor, bar, height - cursor),
      });
    }
  }

  return cells;
}

/**
 * Plan a compound-lamination glue-up for a feature ring: the strip stack,
 * slice pitch at the saw, block dimensions, kerf-compensated strip lengths,
 * and slice-face preview geometry (1 SVG unit = 1 inch).
 *
 * Model: alternating plates of `stripThickness` / `accentThickness` are
 * face-glued into a loaf, then sliced at `sliceAngleDeg` from the loaf axis.
 * Each slice yields one ring segment of the target `ringHeight`.
 */
export function calculateLamination(
  config: LaminationConfig,
  settings: Pick<ShopSettings, 'sawKerf' | 'endTrimAllowance'>,
): LaminationResult {
  const ringHeight = clamp(finiteOr(config.ringHeight, 0.75), LAMINATION_LIMITS.minRingHeight, 12);
  const segments = Math.max(3, Math.round(finiteOr(config.segments, 3)));
  const sliceAngleDeg = clamp(
    finiteOr(config.sliceAngleDeg, 45),
    LAMINATION_LIMITS.minSliceAngleDeg,
    LAMINATION_LIMITS.maxSliceAngleDeg,
  );
  const stripThickness = clamp(
    finiteOr(config.stripThickness, 0.75),
    LAMINATION_LIMITS.minStripThickness,
    4,
  );
  const accentThickness = clamp(
    finiteOr(config.accentThickness, 0.125),
    LAMINATION_LIMITS.minAccentThickness,
    2,
  );
  const sawKerf = clamp(finiteOr(settings.sawKerf, 0), 0, 1);
  const endTrim = clamp(finiteOr(settings.endTrimAllowance, 0), 0, 12);

  const primaryId = config.primarySpeciesId || 'maple';
  const accentId = config.accentSpeciesId || primaryId;
  const tertiaryId = config.tertiarySpeciesId || accentId;

  const alphaRad = degToRad(sliceAngleDeg);
  const sinA = Math.sin(alphaRad);

  const slicePitch = ringHeight / sinA;
  const kerfPerSlice = sawKerf / sinA;
  const sliceCount = segments;
  const blockLength = sliceCount * (slicePitch + kerfPerSlice) + endTrim;
  const blockWidth = slicePitch + endTrim;

  const layers = buildLayerStack(
    config.preset,
    primaryId,
    accentId,
    tertiaryId,
    stripThickness,
    accentThickness,
    blockWidth,
  );
  const stackHeight = layers.reduce((sum, l) => sum + l.thickness, 0);

  const lengthBySpecies: Record<string, number> = {};
  for (const layer of layers) {
    lengthBySpecies[layer.speciesId] = (lengthBySpecies[layer.speciesId] ?? 0) + blockLength;
  }
  const totalStripLength = Object.values(lengthBySpecies).reduce((sum, v) => sum + v, 0);

  const previewWidth = blockWidth;
  const previewHeight = Math.max(slicePitch, kerfPerSlice) * 3 + endTrim;
  const colors =
    config.preset === 'celtic-knot' || config.preset === 'tumbling-block'
      ? [primaryId, accentId, tertiaryId]
      : [primaryId, accentId];
  let cells: LaminationPreviewCell[];
  switch (config.preset) {
    case 'chevron':
      cells = chevronFace(previewWidth, previewHeight, colors);
      break;
    case 'tumbling-block':
      cells = tumblingBlockFace(previewWidth, previewHeight, colors);
      break;
    case 'celtic-knot':
      cells = celticKnotFace(previewWidth, previewHeight, colors);
      break;
  }

  const preview: LaminationPreviewGeometry = {
    width: previewWidth,
    height: previewHeight,
    cells,
  };

  return {
    layers,
    stackHeight,
    slicePitch,
    kerfPerSlice,
    sliceCount,
    blockLength,
    blockWidth,
    totalStripLength,
    lengthBySpecies,
    preview,
  };
}
