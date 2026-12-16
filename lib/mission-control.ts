// Mission Control's layout: where each open window goes when they are all shown at once.
// Plain maths with no React in it, so it can be tested on its own.

export type Rect = { x: number; y: number; width: number; height: number };

/** A window's place in Mission Control: where its top-left corner lands, and how much it shrinks. */
export type Slot = Rect & { scale: number };

export type Fit = { id: string; width: number; height: number };

export type ArrangeOptions = {
  /** Space between windows. */
  gap?: number;
  /** Room kept under each window for its name. */
  label?: number;
  /** Windows are never enlarged past this, so a small window stays small. */
  maxScale?: number;
};

const MIN_SCALE = 0.05;

type Row = { items: Fit[]; width: number; height: number };

/** Lays the windows out left to right at one scale, starting a new row whenever the next one wouldn't fit. */
function pack(items: Fit[], scale: number, width: number, gap: number): Row[] {
  const rows: Row[] = [];
  let row: Row | null = null;
  for (const item of items) {
    const itemWidth = item.width * scale;
    const itemHeight = item.height * scale;
    if (row && row.width + gap + itemWidth <= width + 1e-6) {
      row.items.push(item);
      row.width += gap + itemWidth;
      row.height = Math.max(row.height, itemHeight);
    } else {
      row = { items: [item], width: itemWidth, height: itemHeight };
      rows.push(row);
    }
  }
  return rows;
}

const stackHeight = (rows: Row[], gap: number, label: number) => rows.reduce((sum, row) => sum + row.height + label, 0) + gap * (rows.length - 1);

/**
 * Tiles the windows inside `area`, in the order given. They all shrink by the same amount, so a small window
 * stays small next to a big one, and by as little as possible: the scale is the largest at which every row fits
 * across and all the rows fit down, with room under each window for its label. Windows are never enlarged past
 * `maxScale`. Rows are centred, so a shorter last row sits in the middle.
 */
export function arrange(items: Fit[], area: Rect, { gap = 32, label = 36, maxScale = 1 }: ArrangeOptions = {}): Map<string, Slot> {
  const slots = new Map<string, Slot>();
  if (!items.length) return slots;

  const fits = (scale: number) => {
    const rows = pack(items, scale, area.width, gap);
    return rows.every((row) => row.width <= area.width + 0.5) && stackHeight(rows, gap, label) <= area.height + 0.5;
  };
  // The biggest scale that fits, found by halving the range. (Fitting gets harder as the scale grows.)
  let scale = MIN_SCALE;
  if (fits(maxScale)) scale = maxScale;
  else {
    let low = MIN_SCALE;
    let high = maxScale;
    for (let step = 0; step < 28; step++) {
      const middle = (low + high) / 2;
      if (fits(middle)) low = middle;
      else high = middle;
    }
    scale = low;
  }

  const rows = pack(items, scale, area.width, gap);
  let top = area.y + Math.max(0, (area.height - stackHeight(rows, gap, label)) / 2);
  for (const row of rows) {
    let left = area.x + (area.width - row.width) / 2;
    for (const item of row.items) {
      const width = item.width * scale;
      const height = item.height * scale;
      // Centred in the row, so windows of different heights share a middle line.
      slots.set(item.id, { x: left, y: top + (row.height - height) / 2, width, height, scale });
      left += width + gap;
    }
    top += row.height + label + gap;
  }
  return slots;
}

/**
 * The CSS transform that carries a window from where it rests to its slot. Applied to a zero-size box at the
 * top-left of the screen, scaled about that corner: a point p lands at translate + scale·p.
 */
export function slotTransform(frame: Rect, slot: Slot): string {
  return `translate(${(slot.x - frame.x * slot.scale).toFixed(2)}px, ${(slot.y - frame.y * slot.scale).toFixed(2)}px) scale(${slot.scale.toFixed(4)})`;
}

// ─── Desktops (Spaces) ───────────────────────────────────────────────────────────────────────────
// The strip along the top of Mission Control shows one small picture per desktop, and a window can be dragged
// onto one of them. The maths for both is here.

/** How wide the "+" tile is, as a share of one desktop's picture. */
export const ADD_TILE = 0.55;

/**
 * The size of one desktop's picture in the strip. It has the screen's own proportions, so a window drawn in it
 * has the right shape, and it is as tall as `maxHeight` allows unless the desktops (and the "+" tile) wouldn't
 * fit across the screen, in which case they all shrink together.
 */
export function thumbSize(view: { width: number; height: number }, maxHeight: number, count: number, hasAdd: boolean, gap = 16, margin = 32) {
  const aspect = view.width / view.height;
  const tiles = count + (hasAdd ? ADD_TILE : 0);
  const gaps = (count + (hasAdd ? 1 : 0) - 1) * gap;
  const room = view.width - margin * 2 - gaps;
  const width = Math.max(24, Math.min(maxHeight * aspect, room / tiles));
  return { width, height: width / aspect };
}

/** Where the pointer is, and which part of the window it took hold of (as fractions of its width and height). */
export type Held = { x: number; y: number; u: number; v: number };

/**
 * Where a window sits while it is being dragged: the spot it was grabbed by stays under the pointer, and the
 * window shrinks to half its size as the pointer reaches the strip of desktops, so the pictures stay in view.
 * `resting` is the scale the window had in its slot.
 */
export function dragSlot(frame: Rect, held: Held, resting: number, stripBottom: number, reach = 160): Slot {
  const near = Math.min(1, Math.max(0, (held.y - stripBottom) / reach));
  const scale = resting * (0.5 + 0.5 * near);
  const width = frame.width * scale;
  const height = frame.height * scale;
  return { x: held.x - held.u * width, y: held.y - held.v * height, width, height, scale };
}

/** Where a window ends up when it is dropped onto a desktop's picture: shrunk to sit in its middle. */
export function shrinkInto(frame: Rect, target: Rect, fill = 0.8): Slot {
  const scale = Math.min(target.width / frame.width, target.height / frame.height) * fill;
  const width = frame.width * scale;
  const height = frame.height * scale;
  return { x: target.x + (target.width - width) / 2, y: target.y + (target.height - height) / 2, width, height, scale };
}
