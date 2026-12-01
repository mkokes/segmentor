import { useCallback, useEffect, useState } from 'react';
import type { LumberBoard } from '../types/vessel';

const INVENTORY_KEY = 'segmentor.lumberInventory.v1';

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Starter shop inventory so the bin-packer is useful on first run. */
export function starterBoards(): LumberBoard[] {
  return [
    {
      id: 'board-walnut-1010',
      speciesId: 'walnut',
      label: 'Walnut 10/4 × 10"',
      length: 33,
      width: 9.5,
      thickness: 1.0625,
      quantity: 2,
    },
    {
      id: 'board-maple-88',
      speciesId: 'maple',
      label: 'Maple 8/4 × 8"',
      length: 28,
      width: 7.25,
      thickness: 0.8125,
      quantity: 3,
    },
    {
      id: 'board-cherry-44',
      speciesId: 'cherry',
      label: 'Cherry 4/4 × 5"',
      length: 26,
      width: 4.75,
      thickness: 0.75,
      quantity: 2,
    },
    {
      id: 'board-padauk-accent',
      speciesId: 'padauk',
      label: 'Padauk accent 1/2"',
      length: 18,
      width: 3,
      thickness: 0.5,
      quantity: 2,
    },
  ];
}

function isValidBoard(candidate: unknown): candidate is LumberBoard {
  if (!candidate || typeof candidate !== 'object') return false;
  const obj = candidate as Partial<LumberBoard>;
  return (
    typeof obj.id === 'string' &&
    typeof obj.speciesId === 'string' &&
    typeof obj.label === 'string' &&
    typeof obj.length === 'number' &&
    typeof obj.width === 'number' &&
    typeof obj.thickness === 'number' &&
    typeof obj.quantity === 'number'
  );
}

function loadBoards(): LumberBoard[] {
  try {
    const raw = localStorage.getItem(INVENTORY_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const valid = parsed.filter(isValidBoard);
        if (valid.length > 0) return valid;
      }
    }
  } catch {
    // Fall back to starter stock when storage is empty or malformed.
  }
  return starterBoards();
}

export function useLumberInventory() {
  const [boards, setBoards] = useState<LumberBoard[]>(loadBoards);

  useEffect(() => {
    try {
      localStorage.setItem(INVENTORY_KEY, JSON.stringify(boards));
    } catch {
      // Ignore quota / private-mode storage errors.
    }
  }, [boards]);

  const addBoard = useCallback(() => {
    setBoards((list) => [
      ...list,
      {
        id: makeId('board'),
        speciesId: 'walnut',
        label: `Board ${list.length + 1}`,
        length: 24,
        width: 6,
        thickness: 0.875,
        quantity: 1,
      },
    ]);
  }, []);

  const updateBoard = useCallback((boardId: string, patch: Partial<LumberBoard>) => {
    setBoards((list) => list.map((b) => (b.id === boardId ? { ...b, ...patch, id: b.id } : b)));
  }, []);

  const removeBoard = useCallback((boardId: string) => {
    setBoards((list) => list.filter((b) => b.id !== boardId));
  }, []);

  const resetInventory = useCallback(() => {
    setBoards(starterBoards());
  }, []);

  return { boards, addBoard, updateBoard, removeBoard, resetInventory };
}
