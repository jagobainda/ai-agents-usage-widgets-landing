export function statusColor(percent: number) {
    if (percent >= 90) return "var(--color-status-danger)";
    if (percent >= 75) return "var(--color-status-high)";
    if (percent >= 50) return "var(--color-status-low)";
    return "var(--color-status-ok)";
}
