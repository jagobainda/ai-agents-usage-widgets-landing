import type { Point } from "../lib/curves";
import { distanceField, flatten, type Box } from "../lib/distance";
import { acrossRoad, channels, ROAD_BOTTOM, ROAD_TOP, roadRows, type createLandscape } from "../lib/landscape";
import type { StandingPalm, Strip } from "../lib/landscape";
import { INK_WIDTH, inks, palette, type Band } from "../lib/palette";
import { CROWN_REACH, mountains, PALM_FOG, palms } from "../lib/scenery";
import { CREST, FAR, GLOWS, groundShaders, LAYERS, NEAR, palmShaders, PLAIN, TERRAIN } from "../lib/shaders";

const VERTEX = [2, 3, 4, 1];
const VERTEX_SIZE = 10;
const QUADS = 16000;
const SOLID = 1000;
const HILL_FOOT = 257;

type Axis = [x: number, y: number, along: number];

interface Pen {
    band: Band;
    along?: (column: number) => number;
    opacity: number;
    glow: number;
    weight: number;
}

const frontHill = flatten(mountains.find(({ name }) => name === "front")!.ridge);

function grow([left, top, right, bottom]: number[], by: number): Box {
    return { left: left - by, top: top - by, width: right - left + 2 * by, height: bottom - top + 2 * by };
}

export function createPainter(gl: WebGL2RenderingContext) {
    function build([vertex, fragment]: string[]) {
        const program = gl.createProgram();
        for (const [type, source] of [
            [gl.VERTEX_SHADER, vertex],
            [gl.FRAGMENT_SHADER, fragment],
        ] as const) {
            const shader = gl.createShader(type)!;
            gl.shaderSource(shader, source);
            gl.compileShader(shader);
            gl.attachShader(program, shader);
        }
        gl.linkProgram(program);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error("The wallpaper cannot be painted");
        const uniforms = new Map<string, WebGLUniformLocation | null>();
        const at = (name: string) => {
            if (!uniforms.has(name)) uniforms.set(name, gl.getUniformLocation(program, name));
            return uniforms.get(name)!;
        };
        return { program, at };
    }

    function texture(unit: number, format: number, width: number, height: number, texels: Uint8Array | Float32Array) {
        const bytes = texels instanceof Uint8Array;
        const made = gl.createTexture();
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, made);
        gl.texImage2D(
            gl.TEXTURE_2D,
            0,
            format,
            width,
            height,
            0,
            bytes ? gl.RGBA : gl.RG,
            bytes ? gl.UNSIGNED_BYTE : gl.FLOAT,
            texels,
        );
        for (const [name, value] of [
            [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
            [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
            [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
            [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
        ])
            gl.texParameteri(gl.TEXTURE_2D, name, value);
        return made;
    }

    const ground = build(groundShaders);
    const palm = build(palmShaders);
    const texels = new Uint8Array(inks.length * INK_WIDTH * 4);
    inks.forEach((row, i) => texels.set(row, i * row.length));
    texture(0, gl.RGBA8, INK_WIDTH, inks.length, texels);

    const shapes = palms.map(({ outline, size }) => {
        const corners = outline.match(/-?[\d.]+ -?[\d.]+/g)!.map(pair => pair.split(" ").map(Number));
        const box = [Math.min, Math.max].flatMap(most => [0, 1].map(axis => most(...corners.map(at => at[axis]))));
        const field = ({ texels, reach }: typeof NEAR, unit: number) => {
            const around = grow(box, reach + 1);
            const { columns, rows, field } = distanceField(outline, around, texels, reach);
            around.width = columns / texels;
            around.height = rows / texels;
            return { ...around, map: texture(unit, gl.RG16F, columns, rows, field) };
        };
        return {
            box,
            near: field(NEAR, 1),
            far: field(FAR, 2),
            style: palette.palms[size],
        };
    });

    const vertices = new Float32Array(QUADS * 4 * VERTEX_SIZE);
    let size = 0;
    let painted = 0;
    const groundArray = gl.createVertexArray();
    const buffer = gl.createBuffer();
    gl.bindVertexArray(groundArray);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, vertices.byteLength, gl.STREAM_DRAW);
    VERTEX.forEach((length, i) => {
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(
            i,
            length,
            gl.FLOAT,
            false,
            VERTEX_SIZE * 4,
            VERTEX.slice(0, i).reduce((sum, before) => sum + before, 0) * 4,
        );
    });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(
        gl.ELEMENT_ARRAY_BUFFER,
        new Uint32Array(
            Array.from({ length: QUADS }, (_, i) => [0, 1, 2, 2, 1, 3].map(corner => i * 4 + corner)).flat(),
        ),
        gl.STATIC_DRAW,
    );
    const palmArray = gl.createVertexArray();
    gl.bindVertexArray(palmArray);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    gl.useProgram(ground.program);
    gl.uniform2fv(
        ground.at("glows"),
        GLOWS.flatMap(layers =>
            Array.from({ length: LAYERS }, (_, i) => [layers[i]?.width ?? 0, layers[i]?.opacity ?? 0]).flat(),
        ),
    );

    let unit = 1;

    function vertex(x: number, y: number, column: number, axis: Axis, pen: Pen) {
        vertices[size++] = x;
        vertices[size++] = y;
        vertices[size++] = axis[0];
        vertices[size++] = axis[1];
        vertices[size++] = axis[2];
        vertices[size++] = pen.band.row;
        vertices[size++] = pen.along ? pen.along(column) : (x - pen.band.from) / pen.band.length;
        vertices[size++] = pen.opacity;
        vertices[size++] = pen.glow;
        vertices[size++] = pen.weight;
    }

    const reachOf = ({ glow, weight }: Pen) => (GLOWS[glow][0].width / 2) * weight + unit;

    function axisOf([fromX, fromY]: Point, [toX, toY]: Point): Axis {
        const length = Math.hypot(toX - fromX, toY - fromY) || 1;
        const [x, y] = [(fromY - toY) / length, (toX - fromX) / length];
        return [x, y, fromX * x + fromY * y];
    }

    function fill(back: Point[], front: Point[], band: Band) {
        const pen = { band, opacity: 1, glow: PLAIN, weight: SOLID };
        for (let i = 1; i < back.length; i++)
            for (const [x, y] of [back[i - 1], back[i], front[i - 1], front[i]]) vertex(x, y, i, [0, 0, 0], pen);
    }

    function polyline(line: Point[], pen: Pen) {
        const reach = reachOf(pen);
        const axes = line.slice(1).map((point, i) => axisOf(line[i], point));
        const corners = line.map((_, i) => {
            const [before = [0, 0], after = before] = [axes[i - 1] ?? axes[i], axes[i]];
            const [x, y] = [before[0] + after[0], before[1] + after[1]];
            const share = (2 * reach) / Math.max(1, x * x + y * y);
            return [x * share, y * share];
        });
        for (let i = 1; i < line.length; i++)
            for (const at of [i - 1, i])
                for (const way of [-1, 1])
                    vertex(
                        line[at][0] + way * corners[at][0],
                        line[at][1] + way * corners[at][1],
                        at,
                        axes[i - 1],
                        pen,
                    );
    }

    function rails(back: Point[], front: Point[], pen: Pen) {
        const reach = reachOf(pen);
        back.forEach((point, i) => {
            const axis = axisOf(point, front[i]);
            const [x, y] = axis;
            for (const line of [back, front])
                for (const way of [-1, 1]) {
                    let offset = reach;
                    for (const beside of [line[i - 1], line[i + 1]]) {
                        if (!beside) continue;
                        const gap = ((beside[0] - line[i][0]) * x + (beside[1] - line[i][1]) * y) * way;
                        if (gap > 0) offset = Math.min(offset, gap / 2);
                    }
                    vertex(line[i][0] + way * offset * x, line[i][1] + way * offset * y, i, axis, pen);
                }
        });
    }

    function addStrip({
        side,
        line,
        nearer,
        outline,
        tone,
        rowOpacity,
        railOpacity,
        crestRow,
        crestOpacity,
        weight,
    }: Strip) {
        const { ink, fill: surface } = palette.ground[side][tone];
        fill(outline.slice(0, line.length), outline.slice(line.length).reverse(), surface);
        rails(line, nearer, { band: ink, opacity: railOpacity, glow: TERRAIN, weight });
        polyline(line, { band: ink, opacity: rowOpacity, glow: TERRAIN, weight });
        if (crestRow < 0 || !crestOpacity) return;
        const { band, first, length } = palette.crests[side][crestRow];
        const along = (column: number) => (column - first) / length;
        polyline(line, { band, along, opacity: crestOpacity, glow: CREST, weight: 1 });
    }

    function addRoad(travelled: number) {
        const add = (y: number, top: number, bottom: number, weight: number, band: Band, opacity: number) => {
            for (const at of [top, bottom])
                for (const [way, x] of acrossRoad(at).entries())
                    vertex(x + (way ? unit : -unit), at, 0, [0, 1, y], {
                        band,
                        along: () => (at - band.from) / band.length,
                        opacity,
                        glow: PLAIN,
                        weight,
                    });
        };
        const { surface, shade, row } = palette.road;
        add(ROAD_TOP + SOLID / 2, ROAD_TOP - unit, ROAD_BOTTOM, SOLID, surface, 1);
        for (const { y, opacity, width } of roadRows(travelled)) {
            if (!opacity) continue;
            const reach = width * 1.5 + unit;
            add(y, y - reach, y + reach, width * 3, shade, opacity * 0.76);
            add(y, y - reach, y + reach, width, row, opacity);
        }
    }

    function drawGround(until: number) {
        const quads = until / VERTEX_SIZE / 4;
        if (quads === painted) return;
        gl.useProgram(ground.program);
        gl.bindVertexArray(groundArray);
        gl.drawElements(gl.TRIANGLES, (quads - painted) * 6, gl.UNSIGNED_INT, painted * 24);
        painted = quads;
    }

    function drawPalm({ palm: kind, scale, x, y, traced, presence, clarity }: StandingPalm) {
        const { box, near, far, style } = shapes[kind];
        const { body, crown, halos, lines } = style;
        const [centreX, centreY, radius] = palms[kind].crown;
        const thickness = scale ** -0.35;
        const { left, top, width, height } = grow(box, (halos[0].width / 2 + 1) * thickness);
        gl.useProgram(palm.program);
        gl.bindVertexArray(palmArray);
        for (const [i, { map }] of [near, far].entries()) {
            gl.activeTexture(gl.TEXTURE1 + i);
            gl.bindTexture(gl.TEXTURE_2D, map);
        }
        gl.uniform4f(palm.at("bounds"), left, top, width, height);
        gl.uniform4f(palm.at("nearBox"), near.left, near.top, near.width, near.height);
        gl.uniform4f(palm.at("farBox"), far.left, far.top, far.width, far.height);
        gl.uniform3f(palm.at("place"), x, y, scale);
        gl.uniform1f(palm.at("pixel"), unit / scale);
        const [red, green, blue] = channels(PALM_FOG).map(value => value / 255);
        gl.uniform4f(palm.at("fog"), red, green, blue, traced ? 0 : presence);
        gl.uniform1f(palm.at("clarity"), clarity);
        gl.uniform1f(palm.at("thickness"), thickness);
        gl.uniform3f(palm.at("body"), body.row, body.from, body.length);
        gl.uniform4f(palm.at("crown"), centreX, centreY, radius * CROWN_REACH, crown.row);
        gl.uniform1i(palm.at("haloCount"), halos.length);
        gl.uniform4fv(
            palm.at("halos"),
            halos.flatMap(({ shift, width, profile }) => [...shift, width / 2, profile.row]),
        );
        gl.uniform3fv(
            palm.at("haloInks"),
            halos.flatMap(({ band }) => [band.row, band.from, band.length]),
        );
        gl.uniform4fv(
            palm.at("lines"),
            lines.flatMap(({ shift, width, opacity }) => [...shift, width / 2, opacity]),
        );
        gl.uniform3fv(
            palm.at("lineInks"),
            lines.flatMap(({ band }) => [band.row, band.from, band.length]),
        );
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }

    function resize(scale: number, x: number, y: number) {
        const { width, height } = gl.canvas;
        unit = 1 / scale;
        gl.viewport(0, 0, width, height);
        for (const { program, at } of [ground, palm]) {
            gl.useProgram(program);
            gl.uniform4f(
                at("view"),
                (2 * scale) / width,
                (-2 * scale) / height,
                (2 * x) / width - 1,
                1 - (2 * y) / height,
            );
            gl.uniform1f(at("pixel"), unit);
            gl.uniform1i(at("inks"), 0);
        }
        gl.useProgram(ground.program);
        gl.uniform2f(ground.at("origin"), x, height - y);
        gl.useProgram(palm.program);
        gl.uniform1i(palm.at("near"), 1);
        gl.uniform1i(palm.at("far"), 2);
    }

    function paint({ beyond, ahead }: ReturnType<ReturnType<typeof createLandscape>>, travelled: number) {
        size = painted = 0;
        const steps: [at: number, step: () => void][] = [];
        const add = (item: Strip | StandingPalm) => {
            if ("line" in item) addStrip(item);
            else steps.push([size, () => drawPalm(item)]);
        };
        beyond.forEach(add);
        steps.push([size, () => gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA)]);
        const crest = frontHill.map(([x, y]): Point => [x, y + unit / 2]);
        fill(
            crest,
            crest.map(([x]) => [x, HILL_FOOT]),
            palette.road.surface,
        );
        polyline(crest, { band: palette.road.surface, opacity: 1, glow: PLAIN, weight: unit });
        steps.push([size, () => gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)]);
        addRoad(travelled);
        ahead.forEach(add);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, vertices, 0, size);
        for (const [at, step] of steps) {
            drawGround(at);
            step();
        }
        drawGround(size);
    }

    return { resize, paint };
}
