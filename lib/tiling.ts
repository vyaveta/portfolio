// Where a window goes when it's tiled: from the green button's menu, from the Window menu or its shortcuts, or by
// dragging it to an edge or a corner of the screen.

import type { Geometry } from "@/components/window-manager/store";
import { DOCK_RESERVED_HEIGHT, MENU_BAR_HEIGHT } from "@/constants/apps";

export type Tile = "fill" | "left" | "right" | "top" | "bottom" | "top-left" | "top-right" | "bottom-left" | "bottom-right";

export const TILE_NAMES: Record<Tile, string> = {
  fill: "Fill", left: "Left", right: "Right", top: "Top", bottom: "Bottom",
  "top-left": "Top Left", "top-right": "Top Right", "bottom-left": "Bottom Left", "bottom-right": "Bottom Right",
};

/** The part of the screen a tile covers, between the menu bar and the Dock. An app that can't get that small keeps its
 *  smallest size, moved in from the edge so all of it shows. */
export function tileGeometry(tile: Tile, minSize = { width: 0, height: 0 }): Geometry {
  const screen = { width: window.innerWidth, height: window.innerHeight - MENU_BAR_HEIGHT - DOCK_RESERVED_HEIGHT };
  const half = { width: Math.round(screen.width / 2), height: Math.round(screen.height / 2) };
  const name = tile.split("-");
  const width = Math.min(screen.width, Math.max(minSize.width, name.includes("left") || name.includes("right") ? half.width : screen.width));
  const height = Math.min(screen.height, Math.max(minSize.height, name.includes("top") || name.includes("bottom") ? half.height : screen.height));
  return {
    x: name.includes("right") ? screen.width - width : 0,
    y: MENU_BAR_HEIGHT + (name.includes("bottom") ? screen.height - height : 0),
    width,
    height,
  };
}

/** The middle of the screen, at the size it is. */
export function centerGeometry({ width, height }: { width: number; height: number }): Geometry {
  const room = window.innerHeight - MENU_BAR_HEIGHT - DOCK_RESERVED_HEIGHT;
  return { x: Math.round((window.innerWidth - width) / 2), y: MENU_BAR_HEIGHT + Math.max(0, Math.round((room - height) / 2)), width, height };
}

/** The tile for a window being dragged with the pointer here, if it's at an edge or in a corner. The top edge fills. */
export function tileAt(x: number, y: number): Tile | null {
  // Easy enough to hit when the browser's own window doesn't reach the edge of the screen.
  const EDGE = 8;
  const CORNER = 90;
  const left = x < EDGE;
  const right = x >= window.innerWidth - EDGE;
  if (left || right) {
    const side = left ? "left" : "right";
    if (y < MENU_BAR_HEIGHT + CORNER) return `top-${side}`;
    if (y > window.innerHeight - CORNER) return `bottom-${side}`;
    return side;
  }
  return y <= 4 ? "fill" : null;
}
