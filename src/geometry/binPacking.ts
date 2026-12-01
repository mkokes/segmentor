import type {
  BinPackResult,
  BoardAllocation,
  LumberBoard,
  PackedCut,
  RequiredStrip,
  RingGeometryMetrics,
  StaveTierMetrics,
  UnplacedStrip,
  UnplacedStripReason,
} from '../types/vessel';

interface BoardInstance {
  board: LumberBoard;
  instanceIndex: number;
  cursor: number; // next free position along the board (inches, kerf included)
  cuts: PackedCut[];
}

/** One required strip run per ring strip-cut spec (already kerf-compensated). */
export function stripsFromRingMetrics(ringMetrics: RingGeometryMetrics[]): RequiredStrip[] {
  const strips: RequiredStrip[] = [];
  for (const ring of ringMetrics) {
    const sourceLabel = ring.isBaseDisk ? 'Base Disk' : `Ring ${ring.index}`;
    for (const cut of ring.stripCuts) {
      strips.push({
        id: `${ring.ringId}:${cut.speciesId}`,
        speciesId: cut.speciesId,
        length: cut.stripLength,
        width: ring.boardWidth,
        thickness: ring.height,
        sourceLabel,
      });
    }
  }
  return strips;
}

/** One required strip run per stave-tier strip-cut spec. */
export function stripsFromStaveMetrics(staveMetrics: StaveTierMetrics[]): RequiredStrip[] {
  const strips: RequiredStrip[] = [];
  for (const tier of staveMetrics) {
    const sourceLabel = `Stave Tier ${tier.index}`;
    const width = Math.max(tier.widthBottom, tier.widthTop);
    for (const cut of tier.stripCuts) {
      strips.push({
        id: `${tier.tierId}:${cut.speciesId}`,
        speciesId: cut.speciesId,
        length: cut.stripLength,
        width,
        thickness: tier.stockThickness,
        sourceLabel,
      });
    }
  }
  return strips;
}

function unplacedFrom(strip: RequiredStrip, reason: UnplacedStripReason): UnplacedStrip {
  return {
    stripId: strip.id,
    speciesId: strip.speciesId,
    sourceLabel: strip.sourceLabel,
    length: strip.length,
    width: strip.width,
    thickness: strip.thickness,
    reason,
  };
}

/**
 * 1D First-Fit Decreasing bin packing of strip runs onto shop lumber.
 *
 * Strips sort longest-first, then drop into the first board instance whose
 * species matches and whose width/thickness clear the strip, honoring the
 * saw kerf between consecutive cuts on the same board. Nothing is ever
 * silently dropped: every strip ends up either placed or reported in
 * `unplaced` with a reason.
 */
export function packStripsOntoBoards(
  requiredStrips: RequiredStrip[],
  inventory: LumberBoard[],
  sawKerf: number,
): BinPackResult {
  const kerf = Number.isFinite(sawKerf) && sawKerf > 0 ? sawKerf : 0;
  const epsilon = 1e-9;

  const instances: BoardInstance[] = [];
  for (const board of inventory) {
    const qty = Number.isFinite(board.quantity) ? Math.max(0, Math.floor(board.quantity)) : 0;
    for (let i = 0; i < qty; i++) {
      instances.push({ board, instanceIndex: i, cursor: 0, cuts: [] });
    }
  }

  // FFD: longest strips first, stable for equal lengths.
  const sorted = requiredStrips.toSorted((a, b) => b.length - a.length);

  const unplaced: UnplacedStrip[] = [];
  for (const strip of sorted) {
    if (
      !Number.isFinite(strip.length) ||
      !Number.isFinite(strip.width) ||
      !Number.isFinite(strip.thickness) ||
      strip.length <= 0 ||
      strip.width <= 0 ||
      strip.thickness <= 0
    ) {
      unplaced.push(unplacedFrom(strip, 'invalid'));
      continue;
    }

    const sameSpecies = instances.filter((b) => b.board.speciesId === strip.speciesId);
    if (sameSpecies.length === 0) {
      unplaced.push(unplacedFrom(strip, 'species-not-in-stock'));
      continue;
    }
    if (sameSpecies.every((b) => b.board.width + epsilon < strip.width)) {
      unplaced.push(unplacedFrom(strip, 'too-narrow'));
      continue;
    }
    if (sameSpecies.every((b) => b.board.thickness + epsilon < strip.thickness)) {
      unplaced.push(unplacedFrom(strip, 'too-thick'));
      continue;
    }

    let placed = false;
    for (const bin of sameSpecies) {
      const start = bin.cuts.length === 0 ? 0 : bin.cursor + kerf;
      if (start + strip.length <= bin.board.length + epsilon) {
        bin.cuts.push({
          stripId: strip.id,
          speciesId: strip.speciesId,
          sourceLabel: strip.sourceLabel,
          offset: start,
          length: strip.length,
        });
        bin.cursor = start + strip.length;
        placed = true;
        break;
      }
    }
    if (!placed) {
      unplaced.push(unplacedFrom(strip, 'not-enough-length'));
    }
  }

  const allocations: BoardAllocation[] = [];
  for (const bin of instances) {
    if (bin.cuts.length === 0) continue;
    const usedLength = bin.cursor;
    const offcut = Math.max(0, bin.board.length - usedLength);
    allocations.push({
      boardId: bin.board.id,
      instanceIndex: bin.instanceIndex,
      label:
        bin.board.quantity > 1 ? `${bin.board.label} #${bin.instanceIndex + 1}` : bin.board.label,
      speciesId: bin.board.speciesId,
      length: bin.board.length,
      width: bin.board.width,
      thickness: bin.board.thickness,
      cuts: bin.cuts,
      usedLength,
      offcut,
      utilizationPercent: bin.board.length > 0 ? (usedLength / bin.board.length) * 100 : 0,
    });
  }

  const totalRequiredLength = requiredStrips.reduce(
    (sum, s) => sum + (Number.isFinite(s.length) && s.length > 0 ? s.length : 0),
    0,
  );
  const totalAllocatedLength = allocations.reduce(
    (sum, a) => sum + a.cuts.reduce((s, c) => s + c.length, 0),
    0,
  );
  const totalBoardLength = allocations.reduce((sum, a) => sum + a.length, 0);
  const totalUsedLength = allocations.reduce((sum, a) => sum + a.usedLength, 0);
  const overallUtilizationPercent =
    totalBoardLength > 0 ? (totalUsedLength / totalBoardLength) * 100 : 0;

  return {
    allocations,
    unplaced,
    totalRequiredLength,
    totalAllocatedLength,
    overallUtilizationPercent,
    wastePercent: Math.max(0, 100 - overallUtilizationPercent),
  };
}
