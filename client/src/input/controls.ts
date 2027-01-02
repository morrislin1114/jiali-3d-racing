import { emptyControls, type Controls } from "../game/physics";

export type SteerMode = "slide" | "buttons";

export class InputController {
  autoAccel = false;
  steerMode: SteerMode = "buttons";
  analogSteer = 0;
  cameraQueued = false;
  private keys = new Set<string>();
  private touch = { left: false, right: false, drift: false, nitro: false, brake: false, gas: false };
  private resetQueued = false;
  readonly isTouch: boolean;

  constructor() {
    this.isTouch = window.matchMedia("(pointer: coarse)").matches || "ontouchstart" in window;
    this.autoAccel = false;
    this.steerMode = this.isTouch ? "slide" : "buttons";
    window.addEventListener("keydown", (e) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return;
      const k = e.key.toLowerCase();
      this.keys.add(k);
      if (k === "c") this.cameraQueued = true;
      if (["arrowup", "arrowdown", "arrowleft", "arrowright", " ", "shift"].includes(k) || e.key === " ") {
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
      let activeId: number | null = null;
      const down = (e: PointerEvent) => {
        if (activeId !== null) return;
        e.preventDefault();
        activeId = e.pointerId;
        btn.setPointerCapture(e.pointerId);
        set(name, true);
      };
      const up = (e: PointerEvent) => {
        if (activeId !== e.pointerId) return;
        e.preventDefault();
        activeId = null;
        set(name, false);
      };
      btn.addEventListener("pointerdown", down);
      btn.addEventListener("pointerup", up);
      btn.addEventListener("pointercancel", up);
      btn.addEventListener("lostpointercapture", up);
    });
  }

  bindAnalog(bar: HTMLElement) {
    let activeId: number | null = null;
    const apply = (clientX: number) => {
      const rect = bar.getBoundingClientRect();
      const mid = rect.left + rect.width / 2;
      const half = Math.max(24, rect.width / 2);
      this.analogSteer = Math.max(-1, Math.min(1, (clientX - mid) / half));
      const knob = bar.querySelector<HTMLElement>(".steer-knob");
      if (knob) knob.style.left = `${50 + this.analogSteer * 46}%`;
    };
    const clear = () => {
      activeId = null;
      this.analogSteer = 0;
      const knob = bar.querySelector<HTMLElement>(".steer-knob");
      if (knob) knob.style.left = "50%";
    };
    bar.addEventListener("pointerdown", (e) => {
      if (activeId !== null) return;
      e.preventDefault();
      activeId = e.pointerId;
      bar.setPointerCapture(e.pointerId);
      apply(e.clientX);
    });
    bar.addEventListener("pointermove", (e) => {
      if (activeId !== e.pointerId) return;
      e.preventDefault();
      apply(e.clientX);
    });
    const end = (e: PointerEvent) => {
      if (activeId !== e.pointerId) return;
      e.preventDefault();
      clear();
    };
    bar.addEventListener("pointerup", end);
    bar.addEventListener("pointercancel", end);
    bar.addEventListener("lostpointercapture", end);
  }

  queueReset() {
    this.resetQueued = true;
  }

  consumeReset(): boolean {
    if (this.resetQueued) {
      this.resetQueued = false;
      return true;
    }
    if (this.keys.has("r")) {
      this.keys.delete("r");
      return true;
    }
    return false;
  }

  consumeCamera(): boolean {
    if (!this.cameraQueued) return false;
    this.cameraQueued = false;
    return true;
  }

  read(): Controls {
    const c = emptyControls();
    const up = this.keys.has("w") || this.keys.has("arrowup") || this.touch.gas;
    const down = this.keys.has("s") || this.keys.has("arrowdown") || this.touch.brake;
    const left = this.keys.has("a") || this.keys.has("arrowleft") || this.touch.left;
    const right = this.keys.has("d") || this.keys.has("arrowright") || this.touch.right;
    c.throttle = up || this.autoAccel ? 1 : 0;
    c.brake = down ? 1 : 0;
    const keySteer = (right ? 1 : 0) - (left ? 1 : 0);
    if (this.steerMode === "slide" && Math.abs(this.analogSteer) > 0.02) c.steer = this.analogSteer;
    else c.steer = keySteer;
    c.drift = this.keys.has(" ") || this.touch.drift;
    c.nitro = this.keys.has("shift") || this.touch.nitro;
    return c;
  }
}
