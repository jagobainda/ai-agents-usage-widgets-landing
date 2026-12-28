import { palms } from "./scenery";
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
const COLUMNS = 13;
const OUTER_COLUMNS = 7;
const OUTER_EDGE = 19500;
const HORIZON = 1 / (256.4 - VANISHING_POINT[1]) / ROW;
const NEAREST = 9;
export const CYCLE = 56;
const HORIZON_DROP = 1.2;
const TONE_STEPS = 12;

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const ease = (value: number) => clamp(value) ** 2 * (3 - 2 * clamp(value));
const mix = (from: number, to: number, share: number) => from + (to - from) * share;
const between = (from: Point, to: Point, share: number): Point => [
    mix(from[0], to[0], share),
    mix(from[1], to[1], share),
];

const depthAt = (y: number) => 1 / (y - VANISHING_POINT[1]) / ROW;
const wrap = (depth: number) => ((((depth - NEAREST) % CYCLE) + CYCLE) % CYCLE) + NEAREST;
const drop = (depth: number) => HORIZON_DROP * Math.max(0, depth - HORIZON) ** 2;
const project = ([x, y]: Point, depth: number): Point => [
    VANISHING_POINT[0] + x / depth,
    VANISHING_POINT[1] + y / depth + drop(depth),
];

function stationsOf({ rails, columns, guides = [], outerHeight, tone, end }: Patch, side: number): Station[] {
    const fromRoad = rails.toReversed();
    const places = columns ?? fromRoad.map((_, i) => i);
    const hidden = guides.map(i => places[rails.length - 1 - i]);
    const edge = fromRoad[0].map(([, y]) => depthAt(y));
    const squeeze = end ? (edge[0] - end) / (edge[0] - edge.at(-1)!) : 1;
    return edge.map((edgeDepth, row) => {
        const depth = edge[0] - (edge[0] - edgeDepth) * squeeze;
        const traced = fromRoad.map((rail): Point => [
            (rail[row][0] - VANISHING_POINT[0]) * depth,
            (rail[row][1] - VANISHING_POINT[1]) * depth,
        ]);
        const last = places.at(-1)!;
        const outer: Point = [side ? OUTER_EDGE : -OUTER_EDGE, outerHeight * HORIZON];
        const nodes = Array.from({ length: COLUMNS + OUTER_COLUMNS }, (_, column): Point => {
            if (column > last) {
                const [x, y] = between(traced.at(-1)!, outer, (column - last) / (COLUMNS + OUTER_COLUMNS - 1 - last));
                return [x, y + 260 * Math.sin(column * 1.7 + depth * 0.45)];
            }
            const next = places.findIndex(place => place >= column);
            const [from, to] = [places[Math.max(0, next - 1)], places[next]];
            return to === column
                ? traced[next]
                : between(traced[next - 1], traced[next], (column - from) / (to - from));
        });
        return {
            depth,
            nodes,
            rails: nodes.map((_, column) => column > last || (places.includes(column) && !hidden.includes(column))),
            tone,
            fine: tone > 0 && row % 3 > 0,
            crest: tone < 2 && row === 0,
        };
    });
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

function simplify(stations: Station[]) {
    const coarse = stations.filter(({ fine }) => !fine);
    coarse.push({ ...coarse[0], depth: coarse[0].depth - CYCLE });
    return stations.map(station => {
        const next = coarse.findIndex(({ depth }) => depth <= station.depth);
        if (!station.fine) return { ...station, rough: station.nodes };
        const [far, near] = [coarse[next - 1], coarse[next]];
        const share = (far.depth - station.depth) / (far.depth - near.depth);
        return { ...station, rough: far.nodes.map((node, column) => between(node, near.nodes[column], share)) };
    });
}

const HIDDEN_RELIEF = [-900, -1500, -500, 1200];

const world = sides.map((patches, side) => {
    const traced = patches.flatMap(patch => stationsOf(patch, side));
    const [last, first] = [traced.at(-1)!, { ...traced[0], depth: traced[0].depth - CYCLE }];
    const relief = HIDDEN_RELIEF.map((height, i): Station => {
        const share = (i + 1) / (HIDDEN_RELIEF.length + 1);
        return {
            ...first,
            depth: mix(last.depth, first.depth, share),
            nodes: last.nodes.map((node, column) => {
                const [x, y] = between(node, first.nodes[column], share);
                return [x, y + height * ease(column / 7)];
            }),
            crest: false,
        };
    });
    return simplify(refine([...traced, ...relief, first]));
});

const toneAt = (depth: number) => 2 * ease((37 - depth) / 16);
const toneOf = ({ depth, tone }: Station, now: number) =>
    2 * clamp((toneAt(now) + (tone - toneAt(depth)) * ease(1 - Math.abs(now - depth) / 8)) / 2);

const terrainAt = (travelled: number, side: number) => {
    const stations = world[side]
        .map(station => {
            const depth = wrap(station.depth - travelled);
            const detail = station.fine ? clamp((34.6 - depth) / 1.9) : 1;
            return {
                ...station,
                depth,
                detail,
                tone: toneOf(station, depth),
                nodes: station.nodes.map((node, i) => project(between(station.rough[i], node, detail), depth)),
            };
        })
        .sort((a, b) => b.depth - a.depth);
    return stations.slice(0, -1).map(({ depth, nodes, rails, tone, detail, crest }, i) => ({
        side,
        depth,
        line: nodes,
        nearer: stations[i + 1].nodes,
        rails,
        tone: Math.round(tone * TONE_STEPS),
        lineOpacity: detail,
        railOpacity: 0.5 + 0.5 * clamp(tone),
        crest,
    }));
};

export type Strip = ReturnType<typeof terrainAt>[number];

const palmsAt = (travelled: number) =>
    palms.map((palm, index) => {
        const depth = wrap(palm.depth - travelled);
        const scale = palm.depth / depth;
        return {
            index,
            depth: depth - 1.5,
            scale,
            x: VANISHING_POINT[0] * (1 - scale),
            y: VANISHING_POINT[1] * (1 - scale) + drop(depth),
        };
    });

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

export const tones = sides.map(patches =>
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
