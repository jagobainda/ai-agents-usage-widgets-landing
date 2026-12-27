const FREQUENCY = 22;
const LONGEST_STEP = 0.064;
const REST_DISTANCE = 0.001;
const REST_SPEED = 0.01;

export class Spring {
    #value = 0;
    #velocity = 0;
    #target = 0;
    #frame = 0;
    #time = 0;
    #onUpdate: (value: number) => void;

    constructor(onUpdate: (value: number) => void) {
        this.#onUpdate = onUpdate;
    }

    to(target: number) {
        this.#target = target;
        if (this.#frame) return;
        this.#time = performance.now();
        this.#frame = requestAnimationFrame(this.#step);
    }

    jump(value: number) {
        cancelAnimationFrame(this.#frame);
        this.#frame = 0;
        this.#velocity = 0;
        this.#target = value;
        this.#value = value;
        this.#onUpdate(value);
    }

    finish() {
        this.jump(this.#target);
    }

    #step = (now: number) => {
        const elapsed = Math.min(Math.max(now - this.#time, 0) / 1000, LONGEST_STEP);
        this.#time = now;
        const distance = this.#value - this.#target;
        const pull = this.#velocity + FREQUENCY * distance;
        const decay = Math.exp(-FREQUENCY * elapsed);
        this.#value = this.#target + (distance + pull * elapsed) * decay;
        this.#velocity = (this.#velocity - FREQUENCY * pull * elapsed) * decay;
        if (Math.abs(this.#value - this.#target) < REST_DISTANCE && Math.abs(this.#velocity) < REST_SPEED) {
            this.finish();
            return;
        }
        this.#onUpdate(this.#value);
        this.#frame = requestAnimationFrame(this.#step);
    };
}
