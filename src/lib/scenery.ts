type Point = [x: number, y: number];

const round = (value: number) => Math.round(value * 10) / 10;
const list = (points: Point[]) => points.map(point => point.map(round).join(" ")).join("L");

function random(seed: number) {
    let state = seed;
    return () => {
        state = (state * 1664525 + 1013904223) % 4294967296;
        return state / 4294967296;
    };
}

export function starField(count: number, width: number, height: number, seed: number) {
    const next = random(seed);
    return Array.from({ length: count }, () => `M${round(next() * width)} ${round(next() ** 1.4 * height)}h0`).join("");
}

export function mountainRange(seed: number) {
    const COLUMNS = 22;
    const ROWS = 9;
    const PEAKS = 6;
    const WIDTH = 300;
    const HEIGHT = 100;
    const next = random(seed);
    const peaks = Array.from({ length: PEAKS }, (_, i) => ({
        x: (i + next() * 0.7) / PEAKS,
        height: 0.6 + next() * 0.4,
        spread: 0.14 + next() * 0.08,
    }));
    const rows = Array.from({ length: ROWS }, (_, row) => {
        const depth = row / (ROWS - 1);
        const drift = (next() - 0.5) * 0.05;
        return Array.from({ length: COLUMNS + 1 }, (_, column): Point => {
            const x = column / COLUMNS;
            const ridge = Math.max(
                0.12,
                ...peaks.map(peak => peak.height * (1 - Math.abs(x + drift - peak.x) / peak.spread)),
            );
            const foothills = 1 - depth ** 1.2;
            return [x * WIDTH, HEIGHT * (1 - ridge * foothills * (1 - x) ** 0.8)];
        });
    });
    return rows.slice(1).map((front, i) => {
        const back = rows[i];
        const ribs = front.map((point, column) => `M${list([back[column], point])}`).join("");
        return `M${list([...back, ...front.toReversed()])}Z${ribs}`;
    });
}

const curve = ([from, control, to]: Point[], t: number): Point =>
    [0, 1].map(axis => (1 - t) ** 2 * from[axis] + 2 * t * (1 - t) * control[axis] + t ** 2 * to[axis]) as Point;

function palmLeaf(control: Point, tip: Point, depth: number) {
    const LEAFLETS = 11;
    const spine: Point[] = [[0, 0], control, tip];
    const edge = Array.from({ length: LEAFLETS }, (_, i) => {
        const t = 1 - (i + 0.7) / LEAFLETS;
        const reach = depth * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.12));
        const [x, y] = curve(spine, t);
        const [notchX, notchY] = curve(spine, Math.max(0, t - 0.04));
        return [
            [x + Math.sign(tip[0]) * reach * 0.25, y + reach],
            [notchX, notchY + reach * 0.42],
        ] satisfies Point[];
    }).flat();
    return `M0 0Q${list([control])} ${list([tip])}L${list(edge)}Z`;
}

export function palmTree() {
    const RINGS = 15;
    const HEIGHT = 330;
    const leaves = [
        palmLeaf([-30, -70], [-104, -84], 24),
        palmLeaf([40, -76], [112, -78], 24),
        palmLeaf([-74, -52], [-150, 18], 32),
        palmLeaf([80, -50], [156, 26], 32),
        palmLeaf([-54, -14], [-104, 84], 30),
        palmLeaf([58, -12], [106, 92], 30),
        palmLeaf([-2, -60], [34, -118], 18),
    ];
    const axis: Point[] = [
        [0, 0],
        [-6, HEIGHT * 0.5],
        [-46, HEIGHT],
    ];
    const side = (direction: number) =>
        Array.from({ length: RINGS + 1 }, (_, i): Point => {
            const [x, y] = curve(axis, i / RINGS);
            return [x + direction * (5 + (i / RINGS) * 4), y];
        });
    const left = side(-1);
    const right = side(1);
    const rings = left.map((point, i) => `M${list([point, [right[i][0], right[i][1] - 5]])}`).join("");
    return { trunk: `M${list(left)}M${list(right)}${rings}`, leaves };
}

export function floorLines(count: number, spacing: number) {
    const STEPS = 6;
    const position = (index: number) => 1 / (1 + spacing * index);
    const easing = (index: number, progress: (t: number) => number) => {
        const travel = position(index - 1) - position(index);
        const stops = Array.from({ length: STEPS + 1 }, (_, i) => {
            const moved = position(index - progress(i / STEPS)) - position(index);
            return (moved / travel).toFixed(3);
        });
        return `linear(${stops.join()})`;
    };
    return Array.from({ length: count }, (_, index) => ({
        top: position(index),
        travel: position(index - 1) - position(index),
        cruise: easing(index, t => t),
        brake: easing(index, t => t + t ** 2 - t ** 3),
    }));
}
