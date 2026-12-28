import type { Point } from "./curves";

export interface Relief {
    columns: number[];
    rows: { depth: number; tilt: number[]; heights: number[] }[];
}

export const VANISHING_POINT: Point = [324, 235];
export const ROW = 0.00088;
export const CYCLE = 90;
export const HORIZON_LINE = 256.4;
export const HORIZON = 1 / (HORIZON_LINE - VANISHING_POINT[1]) / ROW;

export const project = ([x, y]: Point, depth: number): Point => [
    VANISHING_POINT[0] + (100 * x) / depth,
    VANISHING_POINT[1] - (100 * y) / depth,
];
export const unproject = ([x, y]: Point, depth: number): Point => [
    ((x - VANISHING_POINT[0]) * depth) / 100,
    ((VANISHING_POINT[1] - y) * depth) / 100,
];

export function heightAt(line: Point[], at: number) {
    const next = line.findIndex(([x], i) => i && (x - at) * (line[i - 1][0] - at) <= 0);
    if (next < 0) return;
    const [[fromX, fromY], [toX, toY]] = [line[next - 1], line[next]];
    return fromY + ((toY - fromY) * (at - fromX)) / (toX - fromX || 1);
}
