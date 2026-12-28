import { toPoints, type Point } from "./curves";
import { CYCLE, heightAt, HORIZON, ROW, VANISHING_POINT, type Relief } from "./perspective";
import { mountains } from "./scenery";
import { sides } from "./terrain";

const ROAD = -1 / ROW / 100;
const OUTER_COLUMNS = [110, 116.5, 123.5, 131, 139, 147.5, 156.5, 166, 176, 187, 199, 212, 226, 241, 258];
const FLOOR = toPoints("40 -11.36 55 -8.6 75 -6.4 110 -4 260 -3");
const HIDDEN_ROWS = 56;
const SLACK = 14 ** -4;
const UNFRAMED = 200 * SLACK;
const TRACED = 6;
const ROAD_EDGE = 1e4;
const COVER = 0.03;
const IN_VIEW = 3.3;
const UNSEEN = 97.5;

const apart = (a: number, b: number) => Math.abs(((((a - b) % CYCLE) + CYCLE * 1.5) % CYCLE) - CYCLE / 2);
const round = (value: number, digits: number) => Number(value.toFixed(digits));

const frontHill = mountains
    .find(({ name }) => name === "front")!
    .crest.map(([x, y]): Point => [(x - VANISHING_POINT[0]) / 100, (VANISHING_POINT[1] - y) / 100]);

function relieve({ columns: inner, rails, rows: traced, hills }: (typeof sides)[number], side: number): Relief {
    const way = side ? 1 : -1;
    const columns = [...inner, ...OUTER_COLUMNS];
    const rows = traced.map(row => {
        const [depth, tilt] = typeof row === "number" ? [row, ""] : row;
        const line = tilt ? toPoints(tilt) : [[0, depth] as Point];
        return columns.map(
            (_, column) => heightAt(line, column) ?? (column < line[0][0] ? line[0][1] : line.at(-1)![1]),
        );
    });
    const depths = traced.map(row => (typeof row === "number" ? row : row[0]));
    const [first, last] = [depths[0] + CYCLE, depths.at(-1)!];
    for (let i = 1; i < HIDDEN_ROWS; i++) {
        depths.push(last + ((first - last) * i) / HIDDEN_ROWS);
        rows.push(columns.map(() => depths.at(-1)!));
    }

    const size = rows.length * columns.length;
    const node = (row: number, column: number) => ((row + rows.length) % rows.length) * columns.length + column;
    const depthOf = (row: number, column: number) =>
        rows[(row + rows.length) % rows.length][column] + CYCLE * Math.floor(row / rows.length);
    const each = (visit: (index: number, row: number, column: number) => void) =>
        rows.forEach((_, row) => columns.forEach((_, column) => visit(node(row, column), row, column)));

    const drawn = rails.map(([column, points]) => ({
        column,
        points: toPoints(points).map(([x, y]): Point => [
            (100 * columns[column]) / Math.abs(x - VANISHING_POINT[0]),
            y,
        ]),
    }));
    const plain = new Float64Array(size);
    const hold = new Float64Array(size);
    each((index, row, column) => {
        const depth = depthOf(row, column);
        const reach = columns[column];
        plain[index] = hills.reduce(
            (height, hill) =>
                height +
                hill.height *
                    Math.exp(
                        -(((way * reach - hill.x) / hill.width) ** 2) - (apart(depth, hill.depth) / hill.length) ** 2,
                    ),
            heightAt(FLOOR, reach)!,
        );
        const seen = drawn
            .filter(rail => rail.column === column && row < traced.length)
            .map(({ points }) => heightAt(points, depth))
            .find(y => y !== undefined);
        hold[index] = reach / depth > IN_VIEW ? UNFRAMED : SLACK;
        if (column && seen === undefined) return;
        hold[index] = column ? TRACED * (100 / depth) ** 2 : ROAD_EDGE;
        plain[index] = column ? ((VANISHING_POINT[1] - seen!) * depth) / 100 : ROAD;
    });

    const crests = traced.flatMap((_, row) => {
        const runs: Point[][] = [[]];
        columns.forEach((reach, column) => {
            const depth = depthOf(row, column);
            if (hold[node(row, column)] > UNFRAMED)
                runs.at(-1)!.push([(way * reach) / depth, plain[node(row, column)] / depth]);
            else runs.push([]);
        });
        return runs.filter(run => run.length > 1).map(run => ({ depth: depths[row], run }));
    });
    const ceiling = new Float64Array(size).fill(Infinity);
    each((index, row, column) => {
        const depth = depthOf(row, column);
        const across = (way * columns[column]) / depth;
        if (hold[index] > UNFRAMED || Math.abs(across) > IN_VIEW) return;
        const covers = crests.filter(crest => crest.depth < depth - 0.01).map(({ run }) => heightAt(run, across));
        if (depth > HORIZON) covers.push(heightAt(frontHill, across));
        const skyline = Math.max(...covers.map(cover => cover ?? -Infinity));
        if (skyline > -Infinity) ceiling[index] = (skyline - COVER) * depth + 6 * Math.max(0, depth - UNSEEN);
    });

    const links: number[] = [];
    const factors: number[] = [];
    const bend = (nodes: number[], before: number, after: number, weight: number) => {
        const [from, to] = [weight / before, weight / after].map(factor => (2 * factor) / (before + after));
        links.push(...nodes);
        factors.push(from, -from - to, to);
    };
    each((index, row, column) => {
        const depth = depthOf(row, column);
        const [nearer, farther] = [depth - depthOf(row - 1, column), depthOf(row + 1, column) - depth];
        bend([node(row - 1, column), index, node(row + 1, column)], nearer, farther, Math.sqrt((nearer + farther) / 2));
        if (column && column < columns.length - 1)
            bend(
                [index - 1, index, index + 1],
                columns[column] - columns[column - 1],
                columns[column + 1] - columns[column],
                1,
            );
    });
    const heights = settle(links, factors, plain, hold, ceiling);
    return {
        columns: columns.map(reach => way * reach),
        rows: rows.map((line, row) => ({
            depth: round(depths[row], 2),
            tilt: line.map(depth => round(depth - depths[row], 2)),
            heights: line.map((_, column) => round(heights[node(row, column)], 1)),
        })),
    };
}

function settle(nodes: number[], factors: number[], plain: Float64Array, hold: Float64Array, ceiling: Float64Array) {
    const size = plain.length;
    const heights = plain.slice();
    const pressed = new Uint8Array(size);
    const diagonal = hold.slice();
    nodes.forEach((node, i) => (diagonal[node] += factors[i] ** 2));
    const [links, weights] = [Int32Array.from(nodes), Float64Array.from(factors)];
    const pull = new Float64Array(size);
    const stiffen = (values: Float64Array) => {
        for (let i = 0; i < size; i++) pull[i] = (hold[i] + pressed[i]) * values[i];
        for (let i = 0; i < links.length; i += 3) {
            const strain =
                weights[i] * values[links[i]] +
                weights[i + 1] * values[links[i + 1]] +
                weights[i + 2] * values[links[i + 2]];
            for (let end = i; end < i + 3; end++) pull[links[end]] += weights[end] * strain;
        }
    };
    for (let pass = 0; pass < 40; pass++) {
        stiffen(heights);
        const residual = pull.map((value, i) => hold[i] * plain[i] + (pressed[i] ? ceiling[i] : 0) - value);
        const direction = new Float64Array(size);
        let energy = 0;
        for (let step = 0; step < 300; step++) {
            let next = 0;
            for (let i = 0; i < size; i++) next += residual[i] ** 2 / (diagonal[i] + pressed[i]);
            if (next < 1e-6) break;
            for (let i = 0; i < size; i++)
                direction[i] = residual[i] / (diagonal[i] + pressed[i]) + (energy ? next / energy : 0) * direction[i];
            energy = next;
            stiffen(direction);
            let response = 0;
            for (let i = 0; i < size; i++) response += direction[i] * pull[i];
            for (let i = 0; i < size; i++) {
                heights[i] += (energy / response) * direction[i];
                residual[i] -= (energy / response) * pull[i];
            }
        }
        let changes = 0;
        for (let i = 0; i < size; i++) {
            const press = Number(heights[i] > ceiling[i] + (pressed[i] ? -0.001 : 0.01));
            changes += Number(press !== pressed[i]);
            pressed[i] = press;
        }
        if (!changes) break;
    }
    return heights;
}

export const relief = sides.map(relieve);
