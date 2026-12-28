export interface Limit {
    shortLabel: string;
    percent: number;
    resetsIn: number;
}

export function statusColor(percent: number) {
    if (percent >= 90) return "var(--color-status-danger)";
    if (percent >= 75) return "var(--color-status-high)";
    if (percent >= 50) return "var(--color-status-low)";
    return "var(--color-status-ok)";
}

export function formatUntil(minutes: number) {
    if (minutes < 0) return "now";
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    if (hours >= 24) return `${Math.floor(hours / 24)}d ${hours % 24}h ${rest}m`;
    return `${hours}h ${String(rest).padStart(2, "0")}m`;
}

export const resetsText = (minutes: number) => `Resets in ${formatUntil(minutes)}`;

export const updatedText = (time: string) => `Updated · ${time}`;

export function tooltipText(name: string, limits: Limit[], elapsed = 0) {
    const [primary] = limits;
    const inPairs = limits.length > 3;
    return [
        name,
        limits
            .map(({ shortLabel, percent }) => `${shortLabel}: ${percent}%`.replaceAll(" ", "\u00a0"))
            .reduce((text, limit, i) => `${text}${inPairs && i % 2 === 0 ? "\n" : "  ·  "}${limit}`),
        `${primary.shortLabel} reset: ${formatUntil(primary.resetsIn - elapsed)}`,
    ].join("\n");
}
