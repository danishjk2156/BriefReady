import type { Vec3 } from './types';

const MARGIN_X = 2.2;
const MARGIN_Y = 1.25;
const MIN_DISTANCE = 8;
const EMPTY_DISTANCE = 20;

export interface FitView {
  center: Vec3;
  distance: number;
}

/** Camera target and distance that frame every point, card margins included. */
export function fitView(points: readonly Vec3[], fovDeg: number, aspect: number): FitView {
  if (points.length === 0) return { center: [0, 0, 0], distance: EMPTY_DISTANCE };

  const axis = (i: 0 | 1 | 2) => points.map((p) => p[i]);
  const range = (i: 0 | 1 | 2): [number, number] => [Math.min(...axis(i)), Math.max(...axis(i))];
  const [x0, x1] = range(0);
  const [y0, y1] = range(1);
  const [z0, z1] = range(2);

  const tanHalf = Math.tan((fovDeg * Math.PI) / 360);
  const halfW = (x1 - x0) / 2 + MARGIN_X;
  const halfH = (y1 - y0) / 2 + MARGIN_Y;
  const halfD = (z1 - z0) / 2;
  const distance = Math.max(halfH / tanHalf, halfW / (tanHalf * aspect)) + halfD;

  return {
    center: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2],
    distance: Math.max(MIN_DISTANCE, distance),
  };
}
