import { SUNK } from "./landscape";
import { crestGlow, terrainGlow } from "./scenery";

export const GLOWS = [terrainGlow, crestGlow, [{ width: 1, opacity: 1 }]];
export const [TERRAIN, CREST, PLAIN] = GLOWS.keys();
export const LAYERS = 3;
export const CORES = 3;
export const NEAR = { texels: 5, reach: 2 };
export const FAR = { texels: 0.5, reach: 24 };
const MOST_HALOS = 3;

const SHARED = `#version 300 es
precision highp float;
uniform sampler2D inks;
uniform float pixel;
out vec4 colour;
vec4 inkAt(float row, float position) {
    return textureLod(inks, vec2(position, (row + 0.5) / float(textureSize(inks, 0).y)), 0.0);
}
float covered(float away, float reach) {
    return max(0.0, min(away + pixel / 2.0, reach) - max(away - pixel / 2.0, -reach)) / pixel;
}
`;

const PLACE = `#version 300 es
uniform vec4 view;
vec4 onScreen(vec2 point) {
    return vec4(point * view.xy + view.zw, 0, 1);
}
`;

export const groundShaders = [
    `${PLACE}
layout(location = 0) in vec2 point;
layout(location = 1) in vec3 line;
layout(location = 2) in vec4 ink;
layout(location = 3) in float weight;
flat out vec3 axis;
flat out float breadth;
out vec4 paint;
void main() {
    axis = line;
    breadth = weight;
    paint = ink;
    gl_Position = onScreen(point);
}`,
    `${SHARED}
flat in vec3 axis;
flat in float breadth;
in vec4 paint;
uniform vec2 origin;
uniform vec2 glows[${GLOWS.length * LAYERS}];
void main() {
    vec2 point = (gl_FragCoord.xy - origin) * vec2(pixel, -pixel);
    float side = dot(point, axis.xy) - axis.z;
    vec4 ink = inkAt(paint.x, paint.y);
    int glow = int(paint.w + 0.5);
    float clear = 1.0;
    for (int i = glow * ${LAYERS}; i < (glow + 1) * ${LAYERS}; i++)
        clear *= 1.0 - ink.a * paint.z * glows[i].y * covered(abs(side), glows[i].x / 2.0 * breadth);
    colour = vec4(ink.rgb * (1.0 - clear), 1.0 - clear);
    if (glow != ${TERRAIN}) return;
    float rim = clear * max(0.0, 0.5 - abs(side - ${SUNK} * axis.y) / pixel);
    colour += vec4(inkAt(paint.x + 1.0, paint.y).rgb * rim, rim);
}`,
];

export const palmShaders = [
    `${PLACE}
layout(location = 0) in vec2 corner;
uniform vec4 bounds;
uniform vec3 place;
out vec2 at;
void main() {
    at = bounds.xy + corner * bounds.zw;
    gl_Position = onScreen(place.xy + at * place.z);
}`,
    `${SHARED}
in vec2 at;
uniform sampler2D near;
uniform sampler2D far;
uniform vec4 nearBox;
uniform vec4 farBox;
uniform vec4 fog;
uniform float clarity;
uniform float thickness;
uniform vec3 body;
uniform vec4 crown;
uniform int haloCount;
uniform vec4 halos[${MOST_HALOS}];
uniform vec3 haloInks[${MOST_HALOS}];
uniform vec4 lines[${CORES}];
uniform vec3 lineInks[${CORES}];
vec4 painted;
vec2 distances(vec2 point) {
    vec2 close = textureLod(near, (point - nearBox.xy) / nearBox.zw, 0.0).xy;
    vec2 away = textureLod(far, (point - farBox.xy) / farBox.zw, 0.0).xy;
    return mix(close, away, step(${(NEAR.reach - 0.05).toFixed(2)}, abs(close)));
}
void cover(vec4 ink, float opacity) {
    float alpha = ink.a * opacity;
    painted = vec4(ink.rgb * alpha, alpha) + painted * (1.0 - alpha);
}
vec4 fade(vec3 ink, float y) {
    return inkAt(ink.x, (y - ink.y) / ink.z);
}
void main() {
    vec2 edge = distances(at);
    if (edge.y > (halos[0].z + 1.0) * thickness) discard;
    float filled = clamp(0.5 - edge.y / pixel, 0.0, 1.0);
    painted = vec4(fog.rgb, 1) * fog.a * filled;
    cover(fade(body, at.y), clarity * filled);
    for (int i = 0; i < haloCount; i++) {
        vec2 point = at - halos[i].xy * thickness;
        float away = distances(point).x;
        float reach = halos[i].z * thickness;
        float dark = 1.0 - inkAt(halos[i].w, away / reach).a;
        cover(fade(haloInks[i], point.y), (1.0 - pow(dark, clarity)) * covered(away, reach));
    }
    cover(inkAt(crown.w, distance(at, crown.xy) / crown.z), clarity);
    for (int i = 0; i < ${CORES}; i++) {
        vec2 point = at - lines[i].xy * thickness;
        cover(fade(lineInks[i], point.y), lines[i].w * clarity * covered(distances(point).x, lines[i].z * thickness));
    }
    colour = painted;
}`,
];
