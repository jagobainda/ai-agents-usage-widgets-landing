import { toPoints, type Point } from "./curves";

export interface Box {
    left: number;
    top: number;
    width: number;
    height: number;
}

const CURVE_STEPS = 6;

export function flatten(outline: string) {
    const line: Point[] = [];
    for (const [, letter, coordinates] of outline.matchAll(/([MLC])([^MLC]+)/g)) {
        const points = toPoints(coordinates);
        if (letter !== "C") {
            line.push(...points);
            continue;
        }
        const [start, [first, second, end]] = [line.at(-1)!, points];
        for (let step = 1; step <= CURVE_STEPS; step++) {
            const t = step / CURVE_STEPS;
            const at = (axis: 0 | 1) =>
                (1 - t) ** 3 * start[axis] +
                3 * (1 - t) ** 2 * t * first[axis] +
                3 * (1 - t) * t ** 2 * second[axis] +
                t ** 3 * end[axis];
            line.push([at(0), at(1)]);
        }
    }
    return line;
}

export function distanceField(outline: string, { left, top, width, height }: Box, texels: number, reach: number) {
    const [columns, rows] = [Math.round(width * texels), Math.round(height * texels)];
    const field = new Float32Array(columns * rows * 2).fill(reach);
    const winding = new Int8Array(columns * rows);
    const line = flatten(outline).map(([x, y]): Point => [(x - left) * texels - 0.5, (y - top) * texels - 0.5]);
    const margin = reach * texels;
    const within = (value: number, limit: number) => Math.min(limit, Math.max(0, value));
    line.forEach(([fromX, fromY], i) => {
        const closing = i === line.length - 1;
        const [toX, toY] = line[(i + 1) % line.length];
        const [alongX, alongY] = [toX - fromX, toY - fromY];
        const length = alongX ** 2 + alongY ** 2;
        const lastRow = within(Math.floor(Math.max(fromY, toY) + margin) + 1, rows);
        const lastColumn = within(Math.floor(Math.max(fromX, toX) + margin) + 1, columns);
        for (let y = within(Math.ceil(Math.min(fromY, toY) - margin), rows); y < lastRow; y++) {
            for (let x = within(Math.ceil(Math.min(fromX, toX) - margin), columns); x < lastColumn; x++) {
                const share = within(((x - fromX) * alongX + (y - fromY) * alongY) / (length || 1), 1);
                const missX = x - fromX - share * alongX;
                const missY = y - fromY - share * alongY;
                const away = Math.sqrt(missX * missX + missY * missY) / texels;
                const at = 2 * (y * columns + x);
                if (!closing) field[at] = Math.min(field[at], away);
                field[at + 1] = Math.min(field[at + 1], away);
            }
            if (y < fromY === y < toY) continue;
            const crossing = Math.ceil(fromX + ((y - fromY) / alongY) * alongX);
            if (crossing < columns) winding[y * columns + within(crossing, columns)] += Math.sign(alongY);
        }
    });
    for (let y = 0; y < rows; y++)
        for (let x = 0, turns = 0; x < columns; x++) {
            turns += winding[y * columns + x];
            if (turns) field[2 * (y * columns + x) + 1] *= -1;
        }
    return { columns, rows, field };
}
