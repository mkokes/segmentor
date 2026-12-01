import { describe, expect, it } from 'vitest';
import { packStripsOntoBoards, stripsFromRingMetrics, stripsFromStaveMetrics } from '../binPacking';
import { calculateLamination, LAMINATION_LIMITS } from '../lamination';
import { generateMultiRingPattern, normalizePattern, paintSegmentAt } from '../patternGenerator';
import { calculateWedgieTemplate, DEFAULT_WEDGIE_ARM_LENGTH_IN } from '../wedgie';
import { degToRad } from '../units';
import type {
  LaminationConfig,
  LumberBoard,
  RequiredStrip,
  RingConfig,
  RingGeometryMetrics,
  ShopSettings,
  StaveTierMetrics,
} from '../../types/vessel';

/* ------------------------------------------------------------------ */
/* helpers                                                             */
/* ------------------------------------------------------------------ */

function makeRing(id: string, index: number, segments: number, isBaseDisk = false): RingConfig {
  return {
    id,
    index,
    isBaseDisk,
    height: 0.75,
    segments,
    mode: 'closed',
    gapDegrees: 0,
    rotationOffsetDeg: 0,
    speciesPattern: ['maple'],
  };
}

const KERF_SETTINGS: Pick<ShopSettings, 'sawKerf' | 'endTrimAllowance'> = {
  sawKerf: 0.125,
  endTrimAllowance: 1,
};

function baseLamination(overrides: Partial<LaminationConfig> = {}): LaminationConfig {
  return {
    preset: 'chevron',
    ringHeight: 1,
    segments: 8,
    sliceAngleDeg: 30,
    stripThickness: 0.5,
    accentThickness: 0.125,
    primarySpeciesId: 'walnut',
    accentSpeciesId: 'padauk',
    ...overrides,
  };
}

function makeStrip(
  id: string,
  speciesId: string,
  length: number,
  overrides: Partial<RequiredStrip> = {},
): RequiredStrip {
  return {
    id,
    speciesId,
    length,
    width: 3,
    thickness: 0.75,
    sourceLabel: `Ring ${id}`,
    ...overrides,
  };
}

function makeBoard(overrides: Partial<LumberBoard> = {}): LumberBoard {
  return {
    id: 'b1',
    speciesId: 'walnut',
    label: 'Test Board',
    length: 24,
    width: 6,
    thickness: 1,
    quantity: 1,
    ...overrides,
  };
}

function makeRingMetrics(overrides: Partial<RingGeometryMetrics> = {}): RingGeometryMetrics {
  return {
    ringId: 'r2',
    index: 2,
    isBaseDisk: false,
    mode: 'closed',
    yBottom: 1,
    yTop: 2,
    height: 1,
    segments: 16,
    miterAngleDeg: 11.25,
    gapDegrees: 0,
    openPercent: 0,
    indexingAngleDeg: 22.5,
    rOuterFinishedMax: 4,
    rInnerFinishedMin: 3,
    rOuterGlue: 4.125,
    rOuterVertex: 4.2,
    rInnerGlue: 2.875,
    segmentEdgeLength: 1.6,
    innerEdgeLength: 1.1,
    boardWidth: 1.25,
    gapWidthInner: 0,
    gapWidthOuter: 0,
    stripCuts: [{ speciesId: 'walnut', segmentCount: 16, stripLength: 28 }],
    totalLinearLength: 28,
    ...overrides,
  };
}

function wrapIndex(i: number, n: number): number {
  return ((i % n) + n) % n;
}

function countEqual(values: string[], target: string): number {
  return values.filter((v) => v === target).length;
}

/* ------------------------------------------------------------------ */
/* Feature 1: pattern generator                                        */
/* ------------------------------------------------------------------ */

describe('patternGenerator', () => {
  describe('normalizePattern', () => {
    it('cycles a compact pattern to the exact segment count', () => {
      expect(normalizePattern(['a', 'b'], 5)).toEqual(['a', 'b', 'a', 'b', 'a']);
    });

    it('falls back to the fallback species for empty patterns', () => {
      expect(normalizePattern([], 3)).toEqual(['maple', 'maple', 'maple']);
      expect(normalizePattern(['', ''], 2, 'walnut')).toEqual(['walnut', 'walnut']);
    });

    it('filters blank entries before cycling', () => {
      expect(normalizePattern(['a', '', 'b'], 4)).toEqual(['a', 'b', 'a', 'b']);
    });

    it('clamps invalid segment counts to at least 1', () => {
      expect(normalizePattern(['x'], 0)).toEqual(['x']);
      expect(normalizePattern(['x'], Number.NaN)).toEqual(['x']);
      expect(normalizePattern(['x', 'y'], 4.6)).toHaveLength(5);
    });
  });

  describe('paintSegmentAt', () => {
    it('paints the target wedge without mutating the input', () => {
      const before = ['a', 'a', 'a', 'a'];
      const after = paintSegmentAt(before, 4, 2, 'cherry');
      expect(after).toEqual(['a', 'a', 'cherry', 'a']);
      expect(before).toEqual(['a', 'a', 'a', 'a']);
    });

    it('normalizes a shorter pattern first, then paints', () => {
      expect(paintSegmentAt(['a', 'b'], 6, 4, 'x')).toEqual(['a', 'b', 'a', 'b', 'x', 'b']);
    });

    it('ignores out-of-range indices but still normalizes', () => {
      expect(paintSegmentAt(['a'], 3, 99, 'z')).toEqual(['a', 'a', 'a']);
      expect(paintSegmentAt(['a'], 3, -1, 'z')).toEqual(['a', 'a', 'a']);
    });

    it('fills an empty pattern with the brush color', () => {
      expect(paintSegmentAt([], 3, 1, 'padauk')).toEqual(['padauk', 'padauk', 'padauk']);
    });
  });

  describe('generateMultiRingPattern', () => {
    const rings = [
      makeRing('r0', 0, 1, true),
      makeRing('r1', 1, 8),
      makeRing('r2', 2, 8),
      makeRing('r3', 3, 8),
      makeRing('r4', 4, 8),
      makeRing('r5', 5, 8),
    ];
    const baseOptions = {
      startRingIndex: 1,
      endRingIndex: 5,
      primarySpeciesId: 'P',
      accentSpeciesId: 'A',
    };

    it('skips the base disk and sizes every pattern to the ring segments', () => {
      const out = generateMultiRingPattern(rings, { ...baseOptions, preset: 'spiral' });
      expect(Object.keys(out).toSorted()).toEqual(['r1', 'r2', 'r3', 'r4', 'r5']);
      for (const id of Object.keys(out)) expect(out[id]).toHaveLength(8);
    });

    it('spiral rotates one segment per ring with step 1', () => {
      const out = generateMultiRingPattern(rings, {
        ...baseOptions,
        preset: 'spiral',
        stepPerRing: 1,
      });
      const r1 = out.r1!;
      const r2 = out.r2!;
      expect(r1).toEqual(['P', 'P', 'A', 'A', 'P', 'P', 'A', 'A']);
      for (let i = 0; i < 8; i++) {
        expect(r2[i]).toBe(r1[wrapIndex(i + 1, 8)]);
      }
    });

    it('chevron mirrors around the ring center', () => {
      const out = generateMultiRingPattern(rings, {
        ...baseOptions,
        preset: 'chevron',
        startRingIndex: 1,
        endRingIndex: 1,
      });
      const r1 = out.r1!;
      expect(r1).toEqual(['P', 'A', 'A', 'P', 'P', 'P', 'A', 'A']);
      for (let i = 1; i < 8; i++) {
        expect(r1[i]).toBe(r1[wrapIndex(8 - i, 8)]);
      }
    });

    it('diamond balances primary and accent counts like chevron', () => {
      const chevron = generateMultiRingPattern(rings, { ...baseOptions, preset: 'chevron' });
      const diamond = generateMultiRingPattern(rings, { ...baseOptions, preset: 'diamond' });
      expect(countEqual(chevron.r3!, 'P')).toBe(4);
      expect(countEqual(diamond.r3!, 'P')).toBe(4);
      expect(countEqual(diamond.r3!, 'A')).toBe(4);
    });

    it('zigzag bounces: row 3 repeats row 1', () => {
      const out = generateMultiRingPattern(rings, {
        ...baseOptions,
        preset: 'zigzag',
        stepPerRing: 1,
      });
      expect(out.r4).toEqual(out.r2); // bounce rows 1 and 3 share a phase
      expect(out.r3).not.toEqual(out.r2);
    });

    it('background fills out-of-range rings and leaves the base disk out', () => {
      const out = generateMultiRingPattern(rings, {
        ...baseOptions,
        preset: 'spiral',
        startRingIndex: 2,
        endRingIndex: 3,
        backgroundSpeciesId: 'BG',
      });
      expect(out.r0).toBeUndefined();
      expect(out.r1).toEqual(['BG', 'BG', 'BG', 'BG', 'BG', 'BG', 'BG', 'BG']);
      expect(out.r4).toEqual(['BG', 'BG', 'BG', 'BG', 'BG', 'BG', 'BG', 'BG']);
      expect(out.r2).toBeDefined();
      expect(out.r2).not.toContain('BG');
    });

    it('omits out-of-range rings when no background is given', () => {
      const out = generateMultiRingPattern(rings, {
        ...baseOptions,
        preset: 'spiral',
        startRingIndex: 3,
        endRingIndex: 3,
      });
      expect(Object.keys(out)).toEqual(['r3']);
    });

    it('accepts reversed ranges and empty ring lists', () => {
      const reversed = generateMultiRingPattern(rings, {
        ...baseOptions,
        preset: 'spiral',
        startRingIndex: 2,
        endRingIndex: 1,
      });
      expect(Object.keys(reversed).toSorted()).toEqual(['r1', 'r2']);
      expect(generateMultiRingPattern([], { ...baseOptions, preset: 'spiral' })).toEqual({});
    });

    it('defaults an invalid step to 1 and missing accent to primary', () => {
      const out = generateMultiRingPattern(rings, {
        startRingIndex: 1,
        endRingIndex: 1,
        preset: 'spiral',
        primarySpeciesId: 'P',
        accentSpeciesId: '',
        stepPerRing: Number.NaN,
      });
      expect(out.r1).toEqual(['P', 'P', 'P', 'P', 'P', 'P', 'P', 'P']);
    });

    it('respects per-ring segment counts', () => {
      const mixed = [makeRing('r1', 1, 6), makeRing('r2', 2, 12)];
      const out = generateMultiRingPattern(mixed, { ...baseOptions, preset: 'spiral' });
      expect(out.r1).toHaveLength(6);
      expect(out.r2).toHaveLength(12);
    });
  });
});

/* ------------------------------------------------------------------ */
/* Feature 2: lamination planner                                       */
/* ------------------------------------------------------------------ */

describe('lamination', () => {
  it('computes slice pitch, block size, and kerf allowance at 30°', () => {
    const r = calculateLamination(baseLamination(), KERF_SETTINGS);
    expect(r.slicePitch).toBeCloseTo(2, 6); // 1 / sin(30°)
    expect(r.kerfPerSlice).toBeCloseTo(0.25, 6); // 0.125 / sin(30°)
    expect(r.sliceCount).toBe(8);
    expect(r.blockLength).toBeCloseTo(8 * 2.25 + 1, 6);
    expect(r.blockWidth).toBeCloseTo(3, 6); // slicePitch + endTrim
  });

  it('clamps every input to the documented limits', () => {
    const r = calculateLamination(
      baseLamination({
        ringHeight: 0.1,
        segments: 2,
        sliceAngleDeg: 5,
        stripThickness: 0.01,
        accentThickness: 0.005,
      }),
      KERF_SETTINGS,
    );
    const sinMin = Math.sin(degToRad(LAMINATION_LIMITS.minSliceAngleDeg));
    expect(r.slicePitch).toBeCloseTo(LAMINATION_LIMITS.minRingHeight / sinMin, 6);
    expect(r.sliceCount).toBeGreaterThanOrEqual(3);
    const thickLayers = r.layers.filter((l) => l.role === 'primary');
    const thinLayers = r.layers.filter((l) => l.role !== 'primary');
    for (const layer of thickLayers) {
      expect(layer.thickness).toBeGreaterThanOrEqual(LAMINATION_LIMITS.minStripThickness);
    }
    for (const layer of thinLayers) {
      expect(layer.thickness).toBeGreaterThanOrEqual(LAMINATION_LIMITS.minAccentThickness);
    }

    const rHigh = calculateLamination(baseLamination({ sliceAngleDeg: 89 }), KERF_SETTINGS);
    const sinMax = Math.sin(degToRad(LAMINATION_LIMITS.maxSliceAngleDeg));
    expect(rHigh.slicePitch).toBeCloseTo(1 / sinMax, 6);
  });

  it('tolerates non-finite inputs', () => {
    const r = calculateLamination(
      baseLamination({
        ringHeight: Number.NaN,
        segments: Number.NaN,
        sliceAngleDeg: Number.NaN,
      }),
      { sawKerf: Number.NaN, endTrimAllowance: -3 },
    );
    expect(Number.isFinite(r.slicePitch)).toBe(true);
    expect(Number.isFinite(r.blockLength)).toBe(true);
    expect(r.blockLength).toBeGreaterThan(0);
  });

  it('builds the per-preset layer stacks', () => {
    const chevron = calculateLamination(baseLamination(), KERF_SETTINGS);
    expect(chevron.layers).toHaveLength(4);
    expect(chevron.layers.map((l) => l.role)).toEqual(['primary', 'accent', 'primary', 'accent']);

    const tumbling = calculateLamination(
      baseLamination({ preset: 'tumbling-block', tertiarySpeciesId: 'maple' }),
      KERF_SETTINGS,
    );
    expect(tumbling.layers).toHaveLength(5);
    expect(new Set(tumbling.layers.map((l) => l.speciesId)).size).toBe(3);

    const knot = calculateLamination(
      baseLamination({ preset: 'celtic-knot', tertiarySpeciesId: 'maple' }),
      KERF_SETTINGS,
    );
    expect(knot.layers).toHaveLength(7);
    for (const layer of knot.layers) {
      expect(layer.width).toBeCloseTo(knot.blockWidth, 6);
    }

    const tumblingNoTertiary = calculateLamination(
      baseLamination({ preset: 'tumbling-block' }),
      KERF_SETTINGS,
    );
    expect(new Set(tumblingNoTertiary.layers.map((l) => l.speciesId)).size).toBe(2);
  });

  it('reports stack height, per-species kerf-compensated lengths, and totals', () => {
    const r = calculateLamination(baseLamination(), KERF_SETTINGS);
    expect(r.stackHeight).toBeCloseTo(2 * 0.5 + 2 * 0.125, 6);
    expect(r.lengthBySpecies.walnut).toBeCloseTo(2 * r.blockLength, 6);
    expect(r.lengthBySpecies.padauk).toBeCloseTo(2 * r.blockLength, 6);
    expect(r.totalStripLength).toBeCloseTo(4 * r.blockLength, 6);
  });

  it('produces bounded preview geometry for every preset', () => {
    for (const preset of ['chevron', 'tumbling-block', 'celtic-knot'] as const) {
      const r = calculateLamination(
        baseLamination({ preset, tertiarySpeciesId: 'maple' }),
        KERF_SETTINGS,
      );
      expect(r.preview.cells.length).toBeGreaterThan(0);
      expect(r.preview.width).toBeGreaterThan(0);
      expect(r.preview.height).toBeGreaterThan(0);
      for (const cell of r.preview.cells) {
        expect(cell.speciesId.length).toBeGreaterThan(0);
        expect(cell.points.length).toBeGreaterThanOrEqual(4);
        for (const p of cell.points) {
          expect(p.x).toBeGreaterThanOrEqual(-1e-6);
          expect(p.x).toBeLessThanOrEqual(r.preview.width + 1e-6);
          expect(p.y).toBeGreaterThanOrEqual(-1e-6);
          expect(p.y).toBeLessThanOrEqual(r.preview.height + 1e-6);
        }
      }
    }
    const chevron = calculateLamination(baseLamination(), KERF_SETTINGS);
    expect(chevron.preview.cells.every((c) => c.points.length === 6)).toBe(true);
    const tumbling = calculateLamination(
      baseLamination({ preset: 'tumbling-block' }),
      KERF_SETTINGS,
    );
    expect(tumbling.preview.cells).toHaveLength(16);
  });

  it('is deterministic', () => {
    const a = calculateLamination(baseLamination({ preset: 'celtic-knot' }), KERF_SETTINGS);
    const b = calculateLamination(baseLamination({ preset: 'celtic-knot' }), KERF_SETTINGS);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });
});

/* ------------------------------------------------------------------ */
/* Feature 3: bin packing                                              */
/* ------------------------------------------------------------------ */

describe('binPacking', () => {
  const walnutStrips = [
    makeStrip('s1', 'walnut', 12),
    makeStrip('s2', 'walnut', 10),
    makeStrip('s3', 'walnut', 10),
    makeStrip('s4', 'walnut', 6),
  ];
  const twoBoards = [makeBoard({ quantity: 2 })]; // 24" long, 6" wide, 1" thick

  it('packs first-fit decreasing with kerf gaps between cuts', () => {
    const r = packStripsOntoBoards(walnutStrips, twoBoards, 0.125);
    expect(r.unplaced).toHaveLength(0);
    expect(r.allocations).toHaveLength(2);

    const [first, second] = r.allocations;
    // Board 1: 12 then 10 (kerf 0.125 between).
    expect(first!.cuts.map((c) => c.stripId)).toEqual(['s1', 's2']);
    expect(first!.cuts[0]!.offset).toBeCloseTo(0, 9);
    expect(first!.cuts[1]!.offset).toBeCloseTo(12.125, 9);
    expect(first!.usedLength).toBeCloseTo(22.125, 9);
    expect(first!.offcut).toBeCloseTo(1.875, 9);
    expect(first!.utilizationPercent).toBeCloseTo((22.125 / 24) * 100, 6);
    // Board 2: 10 then 6.
    expect(second!.cuts.map((c) => c.stripId)).toEqual(['s3', 's4']);
    expect(second!.cuts[1]!.offset).toBeCloseTo(10.125, 9);
    expect(second!.usedLength).toBeCloseTo(16.125, 9);

    expect(r.totalRequiredLength).toBeCloseTo(38, 9);
    expect(r.totalAllocatedLength).toBeCloseTo(38, 9);
    expect(r.overallUtilizationPercent).toBeCloseTo((38.25 / 48) * 100, 6);
    expect(r.wastePercent).toBeCloseTo(100 - (38.25 / 48) * 100, 6);
  });

  it('labels board instances when quantity > 1', () => {
    const r = packStripsOntoBoards(walnutStrips, twoBoards, 0.125);
    expect(r.allocations.map((a) => a.label)).toEqual(['Test Board #1', 'Test Board #2']);
  });

  it('never silently drops strips: reports every unplaced run with a reason', () => {
    const missingSpecies = packStripsOntoBoards([makeStrip('c1', 'cherry', 10)], twoBoards, 0.125);
    expect(missingSpecies.unplaced[0]?.reason).toBe('species-not-in-stock');

    const tooNarrow = packStripsOntoBoards(
      [makeStrip('s1', 'walnut', 10, { width: 6.5 })],
      twoBoards,
      0.125,
    );
    expect(tooNarrow.unplaced[0]?.reason).toBe('too-narrow');

    const tooThick = packStripsOntoBoards(
      [makeStrip('s1', 'walnut', 10, { thickness: 1.5 })],
      twoBoards,
      0.125,
    );
    expect(tooThick.unplaced[0]?.reason).toBe('too-thick');

    const tooShort = packStripsOntoBoards(
      [makeStrip('s1', 'walnut', 10)],
      [makeBoard({ length: 8 })],
      0.125,
    );
    expect(tooShort.unplaced[0]?.reason).toBe('not-enough-length');

    const invalid = packStripsOntoBoards(
      [makeStrip('s0', 'walnut', 0), makeStrip('sn', 'walnut', -4)],
      twoBoards,
      0.125,
    );
    expect(invalid.unplaced).toHaveLength(2);
    expect(invalid.unplaced.every((u) => u.reason === 'invalid')).toBe(true);

    // Nothing is lost: placed + unplaced == required.
    const mixed = packStripsOntoBoards(
      [...walnutStrips, makeStrip('x1', 'cherry', 30)],
      twoBoards,
      0.125,
    );
    const placedCount = mixed.allocations.reduce((s, a) => s + a.cuts.length, 0);
    expect(placedCount + mixed.unplaced.length).toBe(walnutStrips.length + 1);
  });

  it('accounts for the kerf in remaining space decisions', () => {
    // Two 12" cuts need 12 + kerf + 12 > 24, so they must split across boards.
    const r = packStripsOntoBoards(
      [makeStrip('a', 'walnut', 12), makeStrip('b', 'walnut', 12)],
      twoBoards,
      0.125,
    );
    expect(r.allocations).toHaveLength(2);
    // With zero kerf they share one board exactly.
    const noKerf = packStripsOntoBoards(
      [makeStrip('a', 'walnut', 12), makeStrip('b', 'walnut', 12)],
      twoBoards,
      0,
    );
    expect(noKerf.allocations).toHaveLength(1);
    expect(noKerf.allocations[0]!.cuts).toHaveLength(2);
  });

  it('handles empty inventory and zero-quantity boards', () => {
    const empty = packStripsOntoBoards(walnutStrips, [], 0.125);
    expect(empty.allocations).toHaveLength(0);
    expect(empty.unplaced).toHaveLength(4);
    expect(empty.overallUtilizationPercent).toBe(0);
    expect(empty.wastePercent).toBe(100);

    const zeroQty = packStripsOntoBoards(walnutStrips, [makeBoard({ quantity: 0 })], 0.125);
    expect(zeroQty.allocations).toHaveLength(0);
  });

  it('builds required strips from ring and stave metrics', () => {
    const strips = stripsFromRingMetrics([
      makeRingMetrics({
        isBaseDisk: true,
        ringId: 'r0',
        index: 0,
        stripCuts: [{ speciesId: 'walnut', segmentCount: 1, stripLength: 9.25 }],
      }),
      makeRingMetrics({
        stripCuts: [
          { speciesId: 'maple', segmentCount: 8, stripLength: 15 },
          { speciesId: 'walnut', segmentCount: 8, stripLength: 15 },
        ],
      }),
    ]);
    expect(strips).toHaveLength(3);
    expect(strips[0]).toMatchObject({
      id: 'r0:walnut',
      length: 9.25,
      width: 1.25,
      thickness: 1,
      sourceLabel: 'Base Disk',
    });
    expect(strips[1]!.id).toBe('r2:maple');
    expect(strips[1]!.sourceLabel).toBe('Ring 2');

    const tier: StaveTierMetrics = {
      tierId: 't1',
      index: 1,
      yBottom: 0.5,
      yTop: 4.5,
      tierHeight: 4,
      staveCount: 12,
      staveLength: 4.2,
      tiltAngleDeg: 5,
      bevelAngleDeg: 7,
      miterAngleDeg: 3,
      rOuterBottom: 3,
      rOuterTop: 3.4,
      rInnerBottom: 2.2,
      rInnerTop: 2.6,
      widthBottom: 1.5,
      widthTop: 1.8,
      polygonalSagitta: 0.1,
      maxCurveBowOut: 0.05,
      maxCurveBowIn: 0.02,
      minRequiredThickness: 1,
      stockThickness: 1.25,
      thicknessMargin: 0.25,
      status: 'safe',
      warningMessage: null,
      stripLengthPerStave: 4.6,
      totalLinearLength: 55.2,
      stripCuts: [{ speciesId: 'white-oak', segmentCount: 12, stripLength: 55.2 }],
    };
    const staveStrips = stripsFromStaveMetrics([tier]);
    expect(staveStrips).toHaveLength(1);
    expect(staveStrips[0]).toMatchObject({
      id: 't1:white-oak',
      length: 55.2,
      width: 1.8,
      thickness: 1.25,
      sourceLabel: 'Stave Tier 1',
    });
  });
});

/* ------------------------------------------------------------------ */
/* Feature 4: wedgie sled templates                                    */
/* ------------------------------------------------------------------ */

describe('wedgie', () => {
  it('computes exact 1:1 vertices for a 4-segment sled', () => {
    const spec = calculateWedgieTemplate(4, 10);
    expect(spec.miterAngleDeg).toBeCloseTo(45, 9);
    expect(spec.includedAngleDeg).toBeCloseTo(90, 9);
    const s = 10 / Math.SQRT2;
    expect(spec.vertices[0]!.x).toBeCloseTo(-s, 9);
    expect(spec.vertices[0]!.y).toBeCloseTo(s, 9);
    expect(spec.vertices[1]!.x).toBeCloseTo(s, 9);
    expect(spec.vertices[1]!.y).toBeCloseTo(s, 9);
    expect(spec.vertices[2]).toEqual({ x: 0, y: 0 });
    expect(spec.boundingBox.width).toBeCloseTo(2 * s, 9);
    expect(spec.boundingBox.height).toBeCloseTo(s, 9);
    expect(spec.boundingBox.minX).toBeCloseTo(-s, 9);
    expect(spec.boundingBox.minY).toBe(0);
  });

  it('presents the true miter angle as the complement of each base angle', () => {
    for (const n of [8, 12, 16, 18, 24, 36]) {
      const spec = calculateWedgieTemplate(n);
      expect(spec.miterAngleDeg).toBeCloseTo(180 / n, 9);
      expect(spec.includedAngleDeg).toBeCloseTo(360 / n, 9);
      const [left, right, apex] = spec.vertices;
      // Angle at the left base corner between the base edge and the sled arm.
      const toApex = { x: apex!.x - left!.x, y: apex!.y - left!.y };
      const toRight = { x: right!.x - left!.x, y: right!.y - left!.y };
      const angle =
        (Math.atan2(toApex.y, toApex.x) - Math.atan2(toRight.y, toRight.x)) * (180 / Math.PI);
      expect(Math.abs(angle)).toBeCloseTo(90 - spec.miterAngleDeg, 6);
    }
  });

  it('keeps arm lengths equal to the configured value and mirrors the wedge', () => {
    const spec = calculateWedgieTemplate(16, 7.5);
    const [left, right, apex] = spec.vertices;
    expect(left!.x).toBeCloseTo(-right!.x, 9);
    expect(Math.hypot(left!.x - apex!.x, left!.y - apex!.y)).toBeCloseTo(7.5, 9);
    expect(Math.hypot(right!.x - apex!.x, right!.y - apex!.y)).toBeCloseTo(7.5, 9);
  });

  it('defaults the arm length and clamps degenerate segment counts', () => {
    expect(calculateWedgieTemplate(12).armLengthIn).toBe(DEFAULT_WEDGIE_ARM_LENGTH_IN);
    expect(calculateWedgieTemplate(2).segments).toBe(3);
    expect(calculateWedgieTemplate(Number.NaN).segments).toBe(3);
    expect(calculateWedgieTemplate(12, 0).armLengthIn).toBe(DEFAULT_WEDGIE_ARM_LENGTH_IN);
    expect(calculateWedgieTemplate(12, -3).armLengthIn).toBe(DEFAULT_WEDGIE_ARM_LENGTH_IN);
    expect(calculateWedgieTemplate(3).includedAngleDeg).toBeCloseTo(120, 9);
  });
});
