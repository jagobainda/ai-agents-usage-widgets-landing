import { roadInk, tones } from "./landscape";
import { palmStyles, type Ink } from "./scenery";
import { CORES } from "./shaders";
import { sides, type Stop } from "./terrain";

export const INK_WIDTH = 1024;

export const channels = (colour: string) => [1, 3, 5].map(i => parseInt(colour.slice(i, i + 2), 16));

export const inks: Uint8Array[] = [];

const domainOf = (...inks: Ink[]) => {
    const positions = inks.flatMap(ink => (typeof ink === "string" ? [0, 1] : ink.map(([position]) => position)));
    return [Math.min(...positions), Math.max(...positions)];
};

function addInk(ink: Ink, [from, to] = domainOf(ink)) {
    const stops: Stop[] =
        typeof ink === "string"
            ? [
                  [0, ink],
                  [1, ink],
              ]
            : ink;
    const length = to - from;
    const texels = new Uint8Array(INK_WIDTH * 4);
    const marks = stops.map(([position, colour, opacity = 1]) => ({
        at: ((position - from) / length) * INK_WIDTH - 0.5,
        channels: [...channels(colour), opacity * 255],
    }));
    for (let texel = 0, next = 1; texel < INK_WIDTH; texel++) {
        while (next < marks.length - 1 && marks[next].at < texel) next++;
        const [before, after] = [marks[next - 1], marks[next]];
        const share = (texel - before.at) / (after.at - before.at);
        for (let i = 0; i < 4; i++)
            texels[texel * 4 + i] = Math.round(before.channels[i] + (after.channels[i] - before.channels[i]) * share);
    }
    return { row: inks.push(texels) - 1, from, length };
}

export type Band = ReturnType<typeof addInk>;

type Layers = (typeof palmStyles)["large"]["lines"];

const halosOf = (lines: Layers) =>
    [...new Set(lines.slice(0, -CORES).map(({ ink }) => ink))].map(ink => lines.filter(line => line.ink === ink));

function profile(layers: Layers) {
    const stops: Stop[] = [];
    let dark = 1;
    for (const { width, opacity } of layers) {
        const edge = width / layers[0].width;
        stops.unshift([edge, "#000000", 1 - dark * (1 - opacity)], [edge, "#000000", 1 - dark]);
        dark *= 1 - opacity;
    }
    return [[0, "#000000", 1 - dark] as Stop, ...stops];
}

export const palette = {
    ground: tones.map(side =>
        side.map(({ ink, fill }) => {
            const domain = domainOf(ink, fill);
            return { ink: addInk(ink, domain), fill: addInk(fill, domain) };
        }),
    ),
    crests: sides.map(({ crests }) =>
        crests.map(({ lights }) => ({
            band: addInk(lights),
            first: lights[0][0],
            length: lights.length - 1,
        })),
    ),
    road: { surface: addInk(roadInk.surface), row: addInk(roadInk.row), shade: addInk(roadInk.shade) },
    palms: Object.fromEntries(
        Object.entries(palmStyles).map(([size, { body, crown, lines }]) => [
            size,
            {
                body: addInk(body),
                crown: addInk(crown),
                halos: halosOf(lines).map(layers => ({
                    ...layers[0],
                    band: addInk(layers[0].ink),
                    profile: addInk(profile(layers)),
                })),
                lines: lines.slice(-CORES).map(line => ({ ...line, band: addInk(line.ink) })),
            },
        ]),
    ),
};
