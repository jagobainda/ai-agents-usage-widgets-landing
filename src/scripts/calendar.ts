import { firstDayOfWeek, monthDays } from "../lib/calendar";

const LANGUAGE = "en";
const WHEEL_STEP = 60;

const clock = document.querySelector<HTMLElement>("[data-clock]")!;
const flyout = document.querySelector<HTMLElement>("#calendar")!;
const panel = flyout.querySelector<HTMLElement>("[data-calendar]")!;
const month = flyout.querySelector<HTMLElement>("#month")!;
const title = flyout.querySelector("[data-month]")!;
const days = flyout.querySelector<HTMLElement>("[data-days]")!;
const collapse = flyout.querySelector<HTMLElement>("[data-collapse]")!;
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const firstDay = firstDayOfWeek(navigator.language);

const inEnglish = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(LANGUAGE, options);
const regional = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(undefined, options);
const time = regional({ hour: "numeric", minute: "2-digit" });
const date = regional({ day: "numeric", month: "numeric", year: "numeric" });
const longDate = inEnglish({ weekday: "long", month: "long", day: "numeric" });
const fullDate = inEnglish({ dateStyle: "full" });
const monthName = inEnglish({ month: "long", year: "numeric" });
const [weekday, weekdayShort] = [inEnglish({ weekday: "long" }), inEnglish({ weekday: "short" })];

let today = new Date();
let shown = today;
let wheel = 0;

const isSameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();

function drawMonth() {
    title.textContent = monthName.format(shown);
    const cells = monthDays(shown, firstDay).map(day => {
        const cell = document.createElement("td");
        const number = document.createElement("time");
        number.dateTime = [day.getFullYear(), day.getMonth() + 1, day.getDate()]
            .map(part => String(part).padStart(2, "0"))
            .join("-");
        number.textContent = String(day.getDate());
        cell.classList.toggle("outside", day.getMonth() !== shown.getMonth());
        if (isSameDay(day, today)) cell.ariaCurrent = "date";
        cell.append(number);
        return cell;
    });
    days.replaceChildren(
        ...Array.from({ length: cells.length / 7 }, (_, week) => {
            const row = document.createElement("tr");
            row.append(...cells.slice(week * 7, week * 7 + 7));
            return row;
        }),
    );
}

function step(months: number) {
    shown = new Date(shown.getFullYear(), shown.getMonth() + months, 1);
    drawMonth();
    if (reducedMotion.matches) return;
    days.animate([{ translate: `0 ${months * 100}%` }, { translate: "0 0" }], {
        duration: 250,
        easing: "cubic-bezier(0, 0, 0, 1)",
    });
}

function drawDate() {
    today = new Date();
    flyout.querySelector("[data-long-date]")!.textContent = longDate.format(today);
    clock.querySelector("[data-date]")!.textContent = date.format(today);
    clock.dataset.tooltip = fullDate.format(today);
    drawMonth();
}

function tick() {
    const now = new Date();
    clock.querySelector("[data-time]")!.textContent = time.format(now);
    if (!isSameDay(now, today)) drawDate();
}

flyout.querySelector("[data-weekdays]")!.append(
    ...monthDays(today, firstDay)
        .slice(0, 7)
        .map(day => {
            const heading = document.createElement("th");
            heading.scope = "col";
            heading.abbr = weekday.format(day);
            heading.textContent = weekdayShort.format(day).slice(0, 2);
            return heading;
        }),
);
for (const button of flyout.querySelectorAll<HTMLElement>("[data-step]")) {
    button.addEventListener("click", () => step(Number(button.dataset.step)));
}
month.addEventListener(
    "wheel",
    event => {
        if (panel.scrollHeight > panel.clientHeight) return;
        event.preventDefault();
        wheel += event.deltaY;
        if (Math.abs(wheel) < WHEEL_STEP) return;
        step(Math.sign(wheel));
        wheel = 0;
    },
    { passive: false },
);
collapse.addEventListener("click", () => {
    month.hidden = !month.hidden;
    collapse.setAttribute("aria-expanded", String(!month.hidden));
});
flyout.addEventListener("beforetoggle", ({ newState }) => {
    if (newState !== "open") return;
    shown = today;
    drawMonth();
});
drawDate();
tick();
setInterval(tick, 1000);
