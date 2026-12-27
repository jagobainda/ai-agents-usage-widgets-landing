export const SITE_URL = "https://example.com";

export function serializeJsonLd(data: object) {
    return JSON.stringify(data).replaceAll("<", "\\u003c");
}
