export type Point = [x: number, y: number];

const round = (value: number) => Math.round(value * 100) / 100;
const command = (letter: string, ...points: Point[]) =>
    letter + points.map(point => point.map(round).join(" ")).join(" ");

export function toPoints(coordinates: string): Point[] {
    const values = coordinates.split(" ").map(Number);
    return Array.from({ length: values.length / 2 }, (_, i) => [values[i * 2], values[i * 2 + 1]]);
}

export function curveThrough(points: Point[]) {
    const at = (i: number) => points[Math.min(points.length - 1, Math.max(0, i))];
    const handle = (i: number, direction: number): Point => [
        at(i)[0] + (direction * (at(i + 1)[0] - at(i - 1)[0])) / 6,
        at(i)[1] + (direction * (at(i + 1)[1] - at(i - 1)[1])) / 6,
    ];
    return points
        .slice(1)
        .map((point, i) => command("C", handle(i, 1), handle(i + 1, -1), point))
        .join("");
}

export const curve = (points: Point[]) => command("M", points[0]) + curveThrough(points);

export const polyline = (points: Point[]) => points.map((point, i) => command(i ? "L" : "M", point)).join("");

export const curves = (lines: string[]) => lines.map(line => curve(toPoints(line))).join("");

export function outline(sections: string[]) {
    let last: Point[] = [];
    return sections
        .map(section => {
            const points = toPoints(section.slice(2));
            const path =
                section[0] === "S"
                    ? curveThrough([...last, ...points])
                    : points.map(point => command(section[0], point)).join("");
            last = points.slice(-1);
            return path;
        })
        .join("");
}
