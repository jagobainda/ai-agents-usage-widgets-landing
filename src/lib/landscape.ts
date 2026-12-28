import type { Point } from "./curves";
import { grove, palms } from "./scenery";
import { sides, type Stop } from "./terrain";
import { CYCLE, heightAt, HORIZON, project, ROW, unproject, VANISHING_POINT, type Relief } from "./perspective";

const NEAREST = 9;
const FARTHEST = NEAREST + CYCLE - 2;
const PALM_HAZE = 80;
const TONE_STEPS = 12;
const REVEAL = 1.2;
const PALM_LEAN = 1.5;
const EDGE = 8;

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const ease = (value: number) => clamp(value) ** 2 * (3 - 2 * clamp(value));
const mix = (from: number, to: number, share: number) => from + (to - from) * share;
const wrap = (depth: number) => ((((depth - NEAREST) % CYCLE) + CYCLE) % CYCLE) + NEAREST;
const depthAt = (y: number) => 1 / (y - VANISHING_POINT[1]) / ROW;

const distanceAt = (depth: number) => ease((depth - 44) / 34);
const toneAt = (depth: number) => 3 - ease((depth - 21.4) / 2.6) - ease((depth - 29.6) / 2.4) - distanceAt(depth);

const lower = (line: Point[], by: number) => line.map(([x, y]): Point => [x, y + by]);

function cut<Station extends { now: number; line: Point[] }>(stations: Station[], depth: number) {
    const crossing = stations.findIndex(({ now }) => now <= depth + 0.001);
    const [far, near] = [stations[crossing - 1], stations[crossing]];
    if (!far || depth - near.now <= 0.001) return crossing;
    const share = (1 / depth - 1 / far.now) / (1 / near.now - 1 / far.now);
    const line = far.line.map(([x, y], column): Point => [
        mix(x, near.line[column][0], share),
        mix(y, near.line[column][1], share),
    ]);
    stations.splice(crossing, 0, { ...far, now: depth, fine: false, line });
    return crossing;
}

function stripsAt({ columns, rows }: Relief, side: number, travelled: number) {
    const stations = rows
        .map(({ depth, tilt, heights }, i) => {
            const now = wrap(depth - travelled);
            return {
                now,
                fine: i % 3 > 0,
                line: columns.map((x, column) => project([x, heights[column]], now + tilt[column])),
            };
        })
        .sort((a, b) => b.now - a.now);
    cut(stations, HORIZON);
    stations.splice(0, cut(stations, FARTHEST));
    return stations.slice(0, -1).map(({ now, fine, line }, i) => {
        const nearer = stations[i + 1].line;
        const outside = line.findIndex(([x]) => x < -EDGE || x > 2 * VANISHING_POINT[0] + EDGE);
        const end = outside < 0 ? columns.length : outside + 1;
        const [back, front] = [line.slice(0, end), nearer.slice(0, end)];
        const clarity = (1 - 0.6 * distanceAt(now)) * ease((FARTHEST - now) / 3);
        return {
            side,
            depth: now,
            line: back,
            nearer: front,
            outline: [...lower(back, 0.35), ...lower(front, 0.6).reverse()],
            tone: Math.round(toneAt(now) * TONE_STEPS),
            rowOpacity: clarity * (fine ? clamp((52 - now) / 8) : 1),
            railOpacity: clarity,
        };
    });
}

export type Strip = ReturnType<typeof stripsAt>[number];
export type StandingPalm = ReturnType<ReturnType<typeof plant>>[number];

function plant(reliefs: Relief[]) {
    const surfaceAt = (x: number, depth: number) => {
        const { columns, rows } = reliefs[x > 0 ? 1 : 0];
        const crossed = rows
            .map(({ depth: at, heights }): Point => [
                wrap(at - depth + NEAREST) - NEAREST,
                heightAt(
                    columns.map((column, i) => [column, heights[i]]),
                    x,
                )!,
            ])
            .sort(([a], [b]) => a - b);
        const [[behind, far], [before, near]] = [crossed[0], crossed.at(-1)!];
        return mix(near, far, (CYCLE - before) / (behind + CYCLE - before));
    };
    const planted = grove.map(({ palm, x, depth, size = 1 }) => {
        const { root, depth: traced } = palms[palm];
        const foot = x === undefined ? unproject(root, traced) : ([x, surfaceAt(x, depth)] as Point);
        return { palm, depth, foot, root, reach: traced * size, traced: x === undefined };
    });
    return (travelled: number) =>
        planted
            .map(({ palm, depth, foot, root, reach, traced }) => {
                const now = wrap(depth - travelled);
                const [x, y] = project(foot, now);
                const scale = reach / now;
                return {
                    palm,
                    depth: now - PALM_LEAN,
                    scale,
                    x: x - root[0] * scale,
                    y: y - root[1] * scale,
                    haze: ease((PALM_HAZE - now) / 22),
                    cover: traced && travelled < depth - NEAREST ? 0 : ease((now - HORIZON) / REVEAL + 1),
                };
            })
            .filter(({ haze }) => haze > 0);
}

export function createLandscape(reliefs: Relief[]) {
    const palmsAt = plant(reliefs);
    return (travelled: number) => {
        const items: (Strip | StandingPalm)[] = [
            ...reliefs.flatMap((relief, side) => stripsAt(relief, side, travelled)),
            ...palmsAt(travelled),
        ].sort((a, b) => b.depth - a.depth);
        const horizon = items.findIndex(({ depth }) => depth <= HORIZON + 0.01);
        return { beyond: items.slice(0, horizon), ahead: items.slice(horizon) };
    };
}

const channels = (colour: string) => [1, 3, 5].map(i => parseInt(colour.slice(i, i + 2), 16));
const blend = (from: string, to: string, share: number) =>
    `#${channels(from)
        .map((value, i) =>
            Math.round(mix(value, channels(to)[i], share))
                .toString(16)
                .padStart(2, "0"),
        )
        .join("")}`;

function colourAt(stops: Stop[], position: number) {
    const next = stops.findIndex(([stop]) => stop >= position);
    if (next < 1) return stops.at(next)![1];
    const [[from, near], [to, far]] = [stops[next - 1], stops[next]];
    return blend(near, far, (position - from) / (to - from));
}

export const tones = sides.map(({ tones: kinds }) =>
    Array.from({ length: (kinds.length - 1) * TONE_STEPS + 1 }, (_, step) => {
        const from = Math.min(kinds.length - 2, Math.floor(step / TONE_STEPS));
        const share = step / TONE_STEPS - from;
        const ramp = (kind: "ink" | "fill") => {
            const positions = [...new Set(kinds.flatMap(patch => patch[kind].map(([position]) => position)))];
            return positions
                .sort((a, b) => a - b)
                .map((position): Stop => [
                    position,
                    blend(colourAt(kinds[from][kind], position), colourAt(kinds[from + 1][kind], position), share),
                ]);
        };
        return { ink: ramp("ink"), fill: ramp("fill") };
    }),
);

export const roadInk: Record<"surface" | "row" | "shade", Stop[]> = {
    surface: [
        [256, "#5cc0f6"],
        [257.044, "#76d8ff"],
        [257.972, "#36f0ff"],
        [259.48, "#36f0ff"],
        [262.38, "#30e6fc"],
        [265.28, "#28d4f2"],
        [267.948, "#2ac2ec"],
        [271.08, "#28b0e8"],
        [274.56, "#2ca6e2"],
        [278.968, "#34a0e0"],
        [281.056, "#3a98e0"],
        [283.26, "#2a7ad8"],
        [287.32, "#2668d6"],
        [291.96, "#305cec"],
        [297.76, "#3444ee"],
        [303.56, "#3c24ea"],
        [308.2, "#3e16e2"],
        [320.96, "#3c0ed8"],
        [372, "#2a00a4"],
    ],
    row: [
        [280, "#4a9cec"],
        [286, "#5aa4ff"],
        [296, "#6896ff"],
        [305, "#7e96ff"],
        [321, "#8486ff"],
    ],
    shade: [
        [280, "#2070cc"],
        [286, "#0852b4"],
        [292, "#0838ae"],
        [298, "#001488"],
        [321, "#040884"],
    ],
};

const ROAD_WIDTH = 4300;
const ROAD_TOP = 256;
const ROAD_BOTTOM = 400;
const ROAD_ROWS = 19;
const NEAREST_ROAD_ROW = 1 / 84.5 / ROW;
const ROAD_ROW_SHIFTS = [0, 0.03, -0.22, -0.1, 0.09, 0.03, -0.03, -0.08, -0.17, -0.38, -0.49];

const acrossRoad = (y: number) => [-1, 1].map(way => VANISHING_POINT[0] + (way * ROAD_WIDTH) / depthAt(y));

export const road = (([topLeft, topRight], [bottomLeft, bottomRight]) =>
    `M${topLeft} ${ROAD_TOP}H${topRight}L${bottomRight} ${ROAD_BOTTOM}H${bottomLeft}Z`)(
    acrossRoad(ROAD_TOP),
    acrossRoad(ROAD_BOTTOM),
);

export const roadRows = (travelled: number) =>
    Array.from({ length: ROAD_ROWS }, (_, i) => {
        const row = Math.floor(travelled) + ROAD_ROWS - 5 - i;
        const y = VANISHING_POINT[1] + 1 / ROW / (NEAREST_ROAD_ROW + row + (ROAD_ROW_SHIFTS[row] ?? 0) - travelled);
        return {
            y,
            from: acrossRoad(y)[0],
            to: acrossRoad(y)[1],
            opacity: clamp((y - 279.5) / 6),
            width: 0.6 + (y - VANISHING_POINT[1]) / 72,
        };
    });
