import { expect, test } from "@playwright/test";
import { firstDayOfWeek, monthDays } from "../../src/lib/calendar";

const SUNDAY = 7;
const MONDAY = 1;

test("a month always starts on the first day of the week of the region", () => {
    for (const firstDay of [MONDAY, SUNDAY])
        for (let index = 0; index < 24; index++) {
            const days = monthDays(new Date(2026, index, 15), firstDay);
            expect(days).toHaveLength(42);
            expect(days[0].getDay()).toBe(firstDay % 7);
            expect(days.slice(0, 7).some(day => day.getDate() === 1)).toBe(true);
        }
    expect([firstDayOfWeek("en-US"), firstDayOfWeek("es-ES")]).toEqual([SUNDAY, MONDAY]);
});
