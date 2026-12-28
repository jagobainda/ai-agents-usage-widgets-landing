const DAYS_SHOWN = 42;

export function firstDayOfWeek(language: string) {
    const locale = new Intl.Locale(language) as Intl.Locale & {
        getWeekInfo?: () => { firstDay: number };
        weekInfo?: { firstDay: number };
    };
    return (locale.getWeekInfo?.() ?? locale.weekInfo)?.firstDay ?? 7;
}

export function monthDays(month: Date, firstDay: number) {
    const [year, index] = [month.getFullYear(), month.getMonth()];
    const before = (new Date(year, index, 1).getDay() - firstDay + 7) % 7;
    return Array.from({ length: DAYS_SHOWN }, (_, i) => new Date(year, index, 1 - before + i));
}
