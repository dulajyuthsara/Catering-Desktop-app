import { readFileSync, writeFileSync } from 'node:fs';

export const MIN_SIZE = { width: 1024, height: 560 };
export const DEFAULT_SIZE = { width: 1366, height: 820 };
/** Enough of the title bar must be on a screen for the mouse to reach it. */
const REACHABLE = { width: 200, height: 40 };

/** Windows returns sizes a few pixels off at 125% or 150% scaling. */
const ROUNDING = 8;

const isWhole = (value) => Number.isSafeInteger(value);

/**
 * Where to open the window. A remembered position counts only if it can still be reached: the
 * second screen may be gone, or the scaling changed. `workAreas` starts with the main screen.
 */
export function fitBounds(saved, workAreas) {
  const [primary] = workAreas;
  const home = workAreas.find((area) => saved && isReachable(saved, area));
  const area = home ?? primary;
  const wanted = home ? saved : DEFAULT_SIZE;
  const width = Math.min(Math.max(wanted.width, MIN_SIZE.width), area.width);
  const height = Math.min(Math.max(wanted.height, MIN_SIZE.height), area.height);
  const bounds = home
    ? { x: clamp(saved.x, area.x, area.x + area.width - width), y: clamp(saved.y, area.y, area.y + area.height - height) }
    : { x: area.x + Math.floor((area.width - width) / 2), y: area.y + Math.floor((area.height - height) / 2) };
  // On a 1366x768 screen the normal size does not fit, so the window fills the screen instead.
  const tooSmall = area.width <= DEFAULT_SIZE.width || area.height < DEFAULT_SIZE.height;
  return { ...bounds, width, height, maximized: home ? saved.maximized === true : tooSmall };
}

const clamp = (value, low, high) => Math.min(Math.max(value, low), Math.max(low, high));

function isReachable({ x, y, width, height }, area) {
  if (![x, y, width, height].every(isWhole)) return false;
  const visibleWidth = Math.min(x + width, area.x + area.width) - Math.max(x, area.x);
  return visibleWidth >= REACHABLE.width && y >= area.y - REACHABLE.height && y <= area.y + area.height - REACHABLE.height;
}

/**
 * What to remember when the window closes. Without this, the rounding would be stored and
 * added again at every start, and the window would grow a little each day.
 */
export function settleBounds(openedWith, now) {
  const isSame = ['x', 'y', 'width', 'height'].every((side) => Math.abs(openedWith[side] - now[side]) <= ROUNDING);
  return isSame ? { ...now, ...openedWith } : now;
}

/** A missing or damaged file only means the normal size. It holds nothing of value. */
export function readBounds(file) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

export function writeBounds(file, bounds) {
  writeFileSync(file, JSON.stringify(bounds));
}
