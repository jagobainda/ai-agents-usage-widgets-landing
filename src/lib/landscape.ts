import { grove, mountains, palms } from "./scenery";
import { sides, type Patch, type Stop } from "./terrain";
import type { Point } from "./curves";

interface Station {
    depth: number;
    nodes: Point[];
    rails: boolean[];
    tone: number;
    fine: boolean;
    crest: boolean;
}

const VANISHING_POINT: Point = [324, 235];
const ROW = 0.00088;
export const HORIZON = 1 / (256.4 - VANISHING_POINT[1]) / ROW;
const NEAREST = 9;
export const CYCLE = 90;
const HAZE = 80;
const IN_VIEW = 3.35;
const TONE_STEPS = 12;
const ROW_STEP = 3.3;
const COLUMNS = [40, 46, 52, 58, 64, 70, 76, 82, 88, 95, 102, 110, 119, 130, 143, 158, 176, 197, 222, 260];
const FLOOR: Point[] = [
    [40, -11.36],
    [52, -8.5],
    [64, -6],
    [76, -3.5],
    [95, 0],
    [125, 6],
    [170, 11],
    [260, 16],
];

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const ease = (value: number) => clamp(value) ** 2 * (3 - 2 * clamp(value));
const mix = (from: number, to: number, share: number) => from + (to - from) * share;
const between = (from: Point, to: Point, share: number): Point => [
    mix(from[0], to[0], share),
    mix(from[1], to[1], share),
];

const depthAt = (y: number) => 1 / (y - VANISHING_POINT[1]) / ROW;
const wrap = (depth: number) => ((((depth - NEAREST) % CYCLE) + CYCLE) % CYCLE) + NEAREST;
const project = ([x, y]: Point, depth: number): Point => [
    VANISHING_POINT[0] + (100 * x) / depth,
    VANISHING_POINT[1] - (100 * y) / depth,
];
const unproject = ([x, y]: Point, depth: number): Point => [
    ((x - VANISHING_POINT[0]) * depth) / 100,
    ((VANISHING_POINT[1] - y) * depth) / 100,
];
const frontHill = {
    depth: 100,
    nodes: mountains.find(({ name }) => name === "front")!.crest.map(point => unproject(point, 100)),
};
const apart = (a: number, b: number) => Math.abs(((((a - b) % CYCLE) + CYCLE * 1.5) % CYCLE) - CYCLE / 2);

function groundAt(side: number, x: number, depth: number) {
    const reach = Math.abs(x);
    const next = Math.max(
        1,
        FLOOR.findIndex(([edge]) => edge >= reach),
    );
    const [near, far] = [FLOOR[next - 1], FLOOR[next]];
    const floor = mix(near[1], far[1], clamp((reach - near[0]) / (far[0] - near[0])));
    return sides[side].hills.reduce(
        (height, hill) =>
            height +
            hill.height * Math.exp(-(((x - hill.x) / hill.width) ** 2) - (apart(depth, hill.depth) / hill.length) ** 2),
        floor,
    );
}

function stationsOf({ rows, columns, guides = [], tone, end }: Patch): Station[] {
    const edge = rows.map(([[, y]]) => depthAt(y));
    const squeeze = end ? (edge[0] - end) / (edge[0] - edge.at(-1)!) : 1;
    return rows.map((row, i) => {
        const depth = edge[0] - (edge[0] - edge[i]) * squeeze;
        const traced = row.map(point => unproject(point, depth));
        const places = (columns ?? COLUMNS.map((_, column) => column)).slice(0, row.length);
        const nodes = Array.from({ length: places.at(-1)! + 1 }, (_, column) => {
            const next = places.findIndex(place => place >= column);
            if (places[next] === column) return traced[next];
            const [from, to] = [places[next - 1], places[next]];
            return between(traced[next - 1], traced[next], (column - from) / (to - from));
        });
        return {
            depth,
            nodes,
            rails: COLUMNS.map(
                (_, column) => !columns?.length || columns.includes(column) || column > columns.at(-1)!,
            ).map((shown, column) => shown && !guides.includes(column)),
            tone,
            fine: tone > 0 && i % 3 > 0,
            crest: tone < 2 && i === 0,
        };
    });
}

function extend(stations: Station[], side: number): Station[] {
    const offsets = stations.flatMap(({ depth, nodes }) =>
        nodes.map(([x, y], column) => {
            const [plainX, plainY] = [COLUMNS[column] * (side ? 1 : -1), groundAt(side, x, depth)];
            return { depth, column, x: x - plainX, y: y - plainY };
        }),
    );
    return stations.map(station => {
        const nodes = [...station.nodes];
        for (let column = nodes.length; column < COLUMNS.length; column++) {
            let [weights, offsetX, offsetY] = [0.02, 0, 0];
            for (const offset of offsets) {
                const distance = (apart(offset.depth, station.depth) / 3) ** 2 + (offset.column - column) ** 2;
                const weight = distance ** -1.5;
                weights += weight;
                offsetX += weight * offset.x;
                offsetY += weight * offset.y;
            }
            const reach = COLUMNS[column] + (offsetX / weights) * (side ? 1 : -1);
            const x = Math.max(reach, Math.abs(nodes[column - 1]?.[0] ?? 0) + 5) * (side ? 1 : -1);
            nodes.push([x, groundAt(side, x, station.depth) + offsetY / weights]);
        }
        return { ...station, nodes };
    });
}

function slopeAt({ depth, nodes }: Pick<Station, "depth" | "nodes">, x: number) {
    const next = nodes.findIndex((node, i) => i && (node[0] / depth - x) * (nodes[i - 1][0] / depth - x) <= 0);
    if (next < 0) return -Infinity;
    const [from, to] = [nodes[next - 1], nodes[next]];
    return mix(from[1], to[1], (x * depth - from[0]) / (to[0] - from[0])) / depth;
}

function hide(stations: Station[], traced: Station[]) {
    const crests: Pick<Station, "depth" | "nodes">[] = [];
    const sunken = stations.toReversed().map(station => {
        const { depth } = station;
        const row = traced.findIndex(other => other.depth === depth);
        const cover = depth > HORIZON ? [frontHill, ...crests] : crests;
        const drops = station.nodes.map(([x, y], column) => {
            const shown = column < (traced[row]?.nodes.length ?? 0);
            if (shown || depth > HAZE + 12 || Math.abs(x / depth) > IN_VIEW) return 0;
            const skyline = Math.max(...cover.map(crest => slopeAt(crest, x / depth)));
            const highest = skyline * depth - 0.6 + 4 * Math.max(0, depth - HAZE);
            return skyline > -Infinity ? Math.max(0, y - highest) : 0;
        });
        const crest = row >= 0 && traced[row].tone !== traced[row - 1]?.tone;
        if (crest) crests.push({ depth, nodes: station.nodes.map(([x, y], column) => [x, y - drops[column]]) });
        return { station, drops, firm: crest ? COLUMNS.length : (traced[row]?.nodes.length ?? 0) };
    });
    return sunken
        .map(({ station, drops, firm }) => ({
            ...station,
            nodes: station.nodes.map(([x, y], column): Point => {
                if (column < firm) return [x, y - drops[column]];
                const spread = sunken.flatMap(other =>
                    other.drops.map(
                        (drop, i) =>
                            drop *
                            Math.exp(
                                -(((i - column) / 1.6) ** 2) - (apart(other.station.depth, station.depth) / 6) ** 2,
                            ),
                    ),
                );
                return [x, y - Math.max(...spread)];
            }),
        }))
        .toReversed();
}

function refine(stations: Station[]) {
    return stations.flatMap((station, i) => {
        const next = stations[i + 1];
        if (!next) return [];
        const steps = Math.max(1, Math.round((station.depth - next.depth) / 1.1));
        return Array.from({ length: steps }, (_, step): Station => {
            if (!step) return station;
            const share = step / steps;
            return {
                ...station,
                depth: mix(station.depth, next.depth, share),
                nodes: station.nodes.map((node, column) => between(node, next.nodes[column], share)),
                tone: mix(station.tone, next.tone, share),
                fine: true,
                crest: false,
            };
        });
    });
}

const world = sides.map(({ patches }, side) => {
    const traced = patches.flatMap(stationsOf);
    const [first, last] = [traced[0], traced.at(-1)!];
    const gap = last.depth + CYCLE - first.depth;
    const steps = Math.round(gap / ROW_STEP);
    const untraced = Array.from({ length: steps - 1 }, (_, i): Station => ({
        ...first,
        depth: last.depth + CYCLE - (gap * (i + 1)) / steps,
        nodes: [],
        rails: COLUMNS.map(() => true),
        crest: false,
    }));
    const all = hide(extend([...untraced, ...traced], side), traced);
    return refine([...all, { ...all[0], depth: all[0].depth - CYCLE }]);
});

function surfaceAt(x: number, depth: number) {
    const stations = world[x > 0 ? 1 : 0].map(({ depth: at, nodes }) => ({ depth: wrap(at - depth), nodes }));
    const { nodes } = stations.reduce((near, station) => (station.depth < near.depth ? station : near));
    return slopeAt({ depth: 1, nodes }, x);
}

const hazeAt = (depth: number) => ease((HAZE - depth) / (HAZE - HORIZON - 1));
const toneAt = (depth: number) => 2 * ease((37 - depth) / 16);
const toneOf = ({ depth, tone }: Station, now: number) =>
    2 * clamp((toneAt(now) + (tone - toneAt(depth)) * ease(1 - Math.abs(now - depth) / 8)) / 2);

const terrainAt = (travelled: number, side: number) => {
    const stations = world[side]
        .map(station => ({ ...station, now: wrap(station.depth - travelled) }))
        .filter(({ now }) => now < HAZE + 2)
        .sort((a, b) => b.now - a.now);
    const crossing = stations.findIndex(({ now }) => now <= HORIZON + 0.001);
    const [far, near] = [stations[crossing - 1], stations[crossing]];
    if (far && HORIZON - near.now > 0.001) {
        const share = (far.now - HORIZON) / (far.now - near.now);
        stations.splice(crossing, 0, {
            ...far,
            now: HORIZON,
            nodes: far.nodes.map((node, column) => between(node, near.nodes[column], share)),
            fine: true,
            crest: false,
        });
    }
    const lines = stations.map(({ nodes, now }) => nodes.map(node => project(node, now)));
    return stations.slice(0, -1).map((station, i) => {
        const { now, rails, fine, crest } = station;
        const tone = toneOf(station, now);
        return {
            side,
            depth: now,
            line: lines[i],
            nearer: lines[i + 1],
            rails,
            tone: Math.round(tone * TONE_STEPS),
            haze: hazeAt(now),
            lineOpacity: fine ? clamp((38.6 - now) / 2.4) : 1,
            railOpacity: 0.5 + 0.5 * clamp(tone),
            crest,
        };
    });
};

export type Strip = ReturnType<typeof terrainAt>[number];

const palmsAt = (travelled: number) =>
    grove
        .map(({ palm, x, depth, size = 1 }) => {
            const { root, depth: tracedDepth } = palms[palm];
            const now = wrap(depth - travelled);
            const foot: Point = x === undefined ? unproject(root, tracedDepth) : [x, surfaceAt(x, depth) - 0.3];
            const [footX, footY] = project(foot, now);
            const scale = (tracedDepth * size) / now;
            return {
                palm,
                depth: now - 1.5,
                scale,
                x: footX - root[0] * scale,
                y: footY - root[1] * scale,
                haze: hazeAt(now),
                clear: ease((HORIZON + 10 - now) / 8.5),
            };
        })
        .filter(({ haze }) => haze > 0);

export type StandingPalm = ReturnType<typeof palmsAt>[number];

export function landscape(travelled: number) {
    const items: (Strip | StandingPalm)[] = [
        ...sides.flatMap((_, side) => terrainAt(travelled, side)),
        ...palmsAt(travelled),
    ].sort((a, b) => b.depth - a.depth);
    const horizon = items.findIndex(({ depth }) => depth <= HORIZON + 0.01);
    return { beyond: items.slice(0, horizon), ahead: items.slice(horizon) };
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

export const tones = sides.map(({ patches }) =>
    Array.from({ length: 2 * TONE_STEPS + 1 }, (_, step) => {
        const from = Math.min(1, Math.floor(step / TONE_STEPS));
        const share = step / TONE_STEPS - from;
        const ramp = (kind: "ink" | "fill") => {
            const positions = [...new Set(patches.flatMap(patch => patch[kind].map(([position]) => position)))];
            return positions
                .sort((a, b) => a - b)
                .map((position): Stop => [
                    position,
                    blend(colourAt(patches[from][kind], position), colourAt(patches[from + 1][kind], position), share),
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

const acrossRoad = (y: number) => [-1, 1].map(way => VANISHING_POINT[0] + (way * ROAD_WIDTH) / depthAt(y));

export const road = (([topLeft, topRight], [bottomLeft, bottomRight]) =>
    `M${topLeft} ${ROAD_TOP}H${topRight}L${bottomRight} ${ROAD_BOTTOM}H${bottomLeft}Z`)(
    acrossRoad(ROAD_TOP),
    acrossRoad(ROAD_BOTTOM),
);

export const roadRows = (travelled: number) =>
    Array.from({ length: ROAD_ROWS }, (_, i) => {
        const y = VANISHING_POINT[1] + 1 / ROW / (NEAREST_ROAD_ROW + ROAD_ROWS - 5 - i - (travelled % 1));
        return {
            y,
            from: acrossRoad(y)[0],
            to: acrossRoad(y)[1],
            opacity: clamp((y - 279.5) / 6),
            width: 0.6 + (y - VANISHING_POINT[1]) / 72,
        };
    });
