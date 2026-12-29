import { emptyControls, type Controls } from "../game/physics";

export class InputController {
  autoAccel = false;
  private keys = new Set<string>();
  private touch = { left: false, right: false, drift: false, nitro: false, brake: false };
  readonly isTouch: boolean;

  constructor() {
    this.isTouch = window.matchMedia("(pointer: coarse)").matches || "ontouchstart" in window;
    this.autoAccel = this.isTouch;
    window.addEventListener("keydown", (e) => {
      this.keys.add(e.key.toLowerCase());
      if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(e.key.toLowerCase()) || e.key === " ") {
        e.preventDefault();
      }
    });
    window.addEventListener("keyup", (e) => this.keys.delete(e.key.toLowerCase()));
  }

  bindTouch(root: HTMLElement) {
    const set = (name: keyof typeof this.touch, on: boolean) => {
      this.touch[name] = on;
    };
    root.querySelectorAll<HTMLElement>("[data-touch]").forEach((btn) => {
      const name = btn.dataset.touch as keyof typeof this.touch;
      const down = (e: Event) => {
        e.preventDefault();
        set(name, true);
      };
      const up = (e: Event) => {
        e.preventDefault();
        set(name, false);
      };
      btn.addEventListener("pointerdown", down);
      btn.addEventListener("pointerup", up);
      btn.addEventListener("pointerleave", up);
      btn.addEventListener("pointercancel", up);
    });
  }

  consumeReset(): boolean {
    if (this.keys.has("r")) {
      this.keys.delete("r");
      return true;
    }
    return false;
  }

  read(): Controls {
    const c = emptyControls();
    const up = this.keys.has("w") || this.keys.has("arrowup");
    const down = this.keys.has("s") || this.keys.has("arrowdown") || this.touch.brake;
    const left = this.keys.has("a") || this.keys.has("arrowleft") || this.touch.left;
    const right = this.keys.has("d") || this.keys.has("arrowright") || this.touch.right;
    c.throttle = up || this.autoAccel ? 1 : 0;
    c.brake = down ? 1 : 0;
    c.steer = (right ? 1 : 0) - (left ? 1 : 0);
    c.drift = this.keys.has("shift") || this.touch.drift;
    c.nitro = this.keys.has(" ") || this.touch.nitro;
    return c;
  }
}
