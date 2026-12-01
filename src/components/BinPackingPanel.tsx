import { AlertTriangle, CheckCircle2, Package, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useMemo } from 'react';
import { findSpecies } from '../data/species';
import {
  packStripsOntoBoards,
  stripsFromRingMetrics,
  stripsFromStaveMetrics,
} from '../geometry/binPacking';
import { formatDimension, fromInches, toInches } from '../geometry/units';
import type { EvaluatedVessel } from '../geometry/vesselMetrics';
import { useLumberInventory } from '../state/useLumberInventory';
import type { UnplacedStripReason, VesselProject } from '../types/vessel';

interface BinPackingPanelProps {
  project: VesselProject;
  evaluated: EvaluatedVessel;
}

const REASON_LABELS: Record<UnplacedStripReason, string> = {
  invalid: 'Invalid strip size',
  'species-not-in-stock': 'Species not in inventory',
  'too-narrow': 'No board wide enough',
  'too-thick': 'No board thick enough',
  'not-enough-length': 'Boards full / too short',
};

export function BinPackingPanel({ project, evaluated }: BinPackingPanelProps) {
  const inventory = useLumberInventory();
  const { unit, displayMode, fractionPrecision } = project.settings;
  const fmt = (inches: number) => formatDimension(inches, unit, displayMode, fractionPrecision);

  const requiredStrips = useMemo(
    () =>
      project.mode === 'stave'
        ? stripsFromStaveMetrics(evaluated.staveMetrics)
        : stripsFromRingMetrics(evaluated.ringMetrics),
    [project.mode, evaluated],
  );

  const result = useMemo(
    () => packStripsOntoBoards(requiredStrips, inventory.boards, project.settings.sawKerf),
    [requiredStrips, inventory.boards, project.settings.sawKerf],
  );

  const numberField = (
    value: number,
    onChange: (next: number) => void,
    min: number,
    step: number,
    ariaLabel: string,
  ) => (
    <input
      type="number"
      min={unit === 'mm' ? min * 25.4 : min}
      step={step}
      value={Number(fromInches(value, unit).toFixed(3))}
      onChange={(e) => onChange(toInches(Number(e.target.value), unit))}
      aria-label={ariaLabel}
    />
  );

  return (
    <section className="panel">
      <div className="panel__header-row">
        <div>
          <h3 className="panel__subheading">
            <Package size={15} style={{ verticalAlign: -2, marginRight: 4 }} />
            Stock Bin-Packing Optimizer
          </h3>
          <p className="panel__sub">
            Maps every required strip run onto the lumber you actually have on hand, kerf included.{' '}
            {fmt(project.settings.sawKerf)} kerf accounted between cuts.
          </p>
        </div>
        <div className="chip-row no-print">
          <button type="button" className="btn btn--ghost" onClick={inventory.addBoard}>
            <Plus size={14} /> Board
          </button>
          <button type="button" className="btn btn--ghost" onClick={inventory.resetInventory}>
            <RotateCcw size={14} /> Reset Stock
          </button>
        </div>
      </div>

      <div className="table-scroll">
        <table className="cut-table">
          <thead>
            <tr>
              <th>Species</th>
              <th>Label</th>
              <th>Length ({unit})</th>
              <th>Width ({unit})</th>
              <th>Thick ({unit})</th>
              <th>Qty</th>
              <th aria-label="Remove board" />
            </tr>
          </thead>
          <tbody>
            {inventory.boards.map((board) => (
              <tr key={board.id}>
                <td>
                  <select
                    value={board.speciesId}
                    aria-label={`${board.label} species`}
                    onChange={(e) => inventory.updateBoard(board.id, { speciesId: e.target.value })}
                  >
                    {project.speciesLibrary.map((sp) => (
                      <option key={sp.id} value={sp.id}>
                        {sp.name}
                      </option>
                    ))}
                  </select>
                </td>
                <td>
                  <input
                    type="text"
                    value={board.label}
                    aria-label="Board label"
                    onChange={(e) => inventory.updateBoard(board.id, { label: e.target.value })}
                  />
                </td>
                <td style={{ minWidth: 90 }}>
                  {numberField(
                    board.length,
                    (v) => inventory.updateBoard(board.id, { length: v }),
                    1,
                    0.25,
                    `${board.label} length`,
                  )}
                </td>
                <td style={{ minWidth: 90 }}>
                  {numberField(
                    board.width,
                    (v) => inventory.updateBoard(board.id, { width: v }),
                    1,
                    0.25,
                    `${board.label} width`,
                  )}
                </td>
                <td style={{ minWidth: 90 }}>
                  {numberField(
                    board.thickness,
                    (v) => inventory.updateBoard(board.id, { thickness: v }),
                    0.125,
                    0.125,
                    `${board.label} thickness`,
                  )}
                </td>
                <td style={{ minWidth: 70 }}>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    value={board.quantity}
                    aria-label={`${board.label} quantity`}
                    onChange={(e) =>
                      inventory.updateBoard(board.id, {
                        quantity: Math.max(0, Math.round(Number(e.target.value) || 0)),
                      })
                    }
                  />
                </td>
                <td>
                  <button
                    type="button"
                    className="btn btn--danger-ghost"
                    aria-label={`Remove ${board.label}`}
                    onClick={() => inventory.removeBoard(board.id)}
                  >
                    <Trash2 size={14} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="stat-grid stat-grid--compact" style={{ marginTop: '0.9rem' }}>
        <div className="stat-card">
          <div className="stat-card__label">Boards Used</div>
          <div className="stat-card__value">{result.allocations.length}</div>
        </div>
        <div className="stat-card">
          <div className="stat-card__label">Required Linear</div>
          <div className="stat-card__value">{fmt(result.totalRequiredLength)}</div>
        </div>
        <div className="stat-card">
          <div className="stat-card__label">Placed Linear</div>
          <div className="stat-card__value">{fmt(result.totalAllocatedLength)}</div>
        </div>
        <div className="stat-card">
          <div className="stat-card__label">Utilization</div>
          <div className="stat-card__value">{result.overallUtilizationPercent.toFixed(1)}%</div>
        </div>
        <div className="stat-card">
          <div className="stat-card__label">Waste</div>
          <div className="stat-card__value">{result.wastePercent.toFixed(1)}%</div>
        </div>
      </div>

      {result.allocations.map((alloc) => {
        const species = findSpecies(project.speciesLibrary, alloc.speciesId);
        return (
          <div key={`${alloc.boardId}-${alloc.instanceIndex}`} className="board-bar-row">
            <div className="board-bar-head">
              <span className="species-mini">
                <span className="swatch" style={{ backgroundColor: species.colorHex }} />
                <strong>{alloc.label}</strong>
                <span className="hint-text mono">
                  {fmt(alloc.length)} × {fmt(alloc.width)} × {fmt(alloc.thickness)}
                </span>
              </span>
              <span className="mono hint-text">
                {alloc.utilizationPercent.toFixed(1)}% used · offcut {fmt(alloc.offcut)}
              </span>
            </div>
            <div
              className="board-bar"
              title={`${alloc.cuts.length} cuts · ${fmt(alloc.usedLength)} used`}
            >
              {alloc.cuts.map((cut) => {
                const cutSpecies = findSpecies(project.speciesLibrary, cut.speciesId);
                return (
                  <div
                    key={cut.stripId}
                    className="board-cut"
                    style={{
                      left: `${(cut.offset / alloc.length) * 100}%`,
                      width: `calc(${(cut.length / alloc.length) * 100}% - 2px)`,
                      backgroundColor: cutSpecies.colorHex,
                    }}
                    title={`${cut.sourceLabel} · ${cutSpecies.name} · ${fmt(cut.length)} @ ${fmt(cut.offset)}`}
                  >
                    {cut.sourceLabel}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}

      {result.unplaced.length > 0 ? (
        <div className="binpack-warning">
          <div className="diag-item diag-item--error">
            <AlertTriangle size={16} />
            <span>
              <strong>Unallocated / Need to Mill</strong> — {result.unplaced.length} strip
              {result.unplaced.length === 1 ? '' : 's'} could not be placed from your inventory.
            </span>
          </div>
          <div className="table-scroll">
            <table className="cut-table">
              <thead>
                <tr>
                  <th>Source</th>
                  <th>Species</th>
                  <th>Length</th>
                  <th>Width</th>
                  <th>Thickness</th>
                  <th>Reason</th>
                </tr>
              </thead>
              <tbody>
                {result.unplaced.map((strip) => {
                  const sp = findSpecies(project.speciesLibrary, strip.speciesId);
                  return (
                    <tr key={strip.stripId} className="row-status--error">
                      <td>{strip.sourceLabel}</td>
                      <td>
                        <span className="species-mini">
                          <span className="swatch" style={{ backgroundColor: sp.colorHex }} />
                          <span>{sp.name}</span>
                        </span>
                      </td>
                      <td className="mono">{fmt(strip.length)}</td>
                      <td className="mono">{fmt(strip.width)}</td>
                      <td className="mono">{fmt(strip.thickness)}</td>
                      <td>{REASON_LABELS[strip.reason]}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="diag-list">
          <div className="diag-item diag-item--safe">
            <CheckCircle2 size={16} />
            All {requiredStrips.length} required strip runs fit in your shop inventory.
          </div>
        </div>
      )}
    </section>
  );
}
