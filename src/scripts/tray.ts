import { Spring } from "../lib/spring";

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

export function animateTray(tray: HTMLElement) {
    const radios = [...tray.querySelectorAll<HTMLInputElement>("input")];
    const popups = radios.map(radio => document.getElementById(radio.getAttribute("aria-describedby")!)!);
    const indicator = tray.querySelector<HTMLElement>("[data-indicator]")!;
    const chosen = () => radios.findIndex(radio => radio.checked);

    const spring = new Spring(position => {
        indicator.style.transform = `translateX(${position * 100}%)`;
        popups.forEach((popup, i) => {
            const distance = i - position;
            popup.style.transform = `translateX(${distance / (1 + Math.abs(distance))}rem)`;
        });
    });

    tray.addEventListener("change", () => (reducedMotion.matches ? spring.jump(chosen()) : spring.to(chosen())));
    reducedMotion.addEventListener("change", () => reducedMotion.matches && spring.finish());
    window.addEventListener("pageshow", () => spring.jump(chosen()));
    spring.jump(chosen());
    tray.dataset.animated = "";
}
