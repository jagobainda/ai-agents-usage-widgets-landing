const root = document.documentElement;
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

function updateAmbience() {
    if (root.dataset.ambience === "off") return;
    if (reducedMotion.matches) root.dataset.ambience = "off";
    else root.dataset.ambience = document.hidden ? "paused" : "on";
}

document.addEventListener("visibilitychange", updateAmbience);
reducedMotion.addEventListener("change", updateAmbience);
updateAmbience();
