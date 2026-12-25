// How the app is laid out in a window (pure, tested in shape.test.ts). Only the room that is left inside the phone's own
// edges counts, never the model of the phone: an iPhone Duo folded, open, turned or beside another app, an iPad and a phone on
// its side all come through here, each time the window changes.
export interface Edges { top: number; right: number; bottom: number; left: number }
/** The widest a page of words and fields grows. */
export const READ = 720;
/** The widest a sheet from the bottom grows; on a wider window it stands in the middle. */
export const SHEET = 640;
/** The width of the tab bar when it stands at the left. */
export const RAIL = 96;
export interface Shape {
  /** The tabs stand at the left: a wide, low window has width to spare and no height to give away. */ rail: boolean;
  /** A list and the thing opened from it fit beside each other. */ split: boolean;
  /** The width of the list when they do. */ list: number;
}
/** `rail` false: a page without tabs (one opened over the tabs). */
export function shapeOf(width: number, height: number, e: Edges, tabs = true): Shape {
  const room = width - e.left - e.right;
  const rail = tabs && room >= 768 && width > height;
  const rest = room - (rail ? RAIL : 0);
  return { rail, split: rest >= 740, list: Math.round(Math.min(420, Math.max(320, rest * 0.42))) };
}
