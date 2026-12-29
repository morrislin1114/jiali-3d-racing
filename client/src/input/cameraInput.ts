import type { FollowCameraState } from "../game/camera";
import { nudgeCameraZoom } from "../game/camera";

export function bindCameraGestures(
  target: HTMLElement,
  getState: () => FollowCameraState,
  setState: (next: FollowCameraState) => void,
) {
  target.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      const delta = e.deltaY > 0 ? -0.18 : 0.18;
      setState(nudgeCameraZoom(getState(), delta));
    },
    { passive: false },
  );

  const pointers = new Map<number, { x: number; y: number }>();
  let pinchStart = 0;
  let pinchZoom = 0;

  const dist = () => {
    const pts = [...pointers.values()];
    if (pts.length < 2) return 0;
    return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
  };

  target.addEventListener("pointerdown", (e) => {
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) {
      pinchStart = dist();
      pinchZoom = getState().zoom;
    }
  });
  target.addEventListener("pointermove", (e) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2 && pinchStart > 8) {
      const ratio = dist() / pinchStart;
      setState(nudgeCameraZoom({ ...getState(), zoom: pinchZoom }, pinchZoom * (ratio - 1)));
    }
  });
  const release = (e: PointerEvent) => {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinchStart = 0;
  };
  target.addEventListener("pointerup", release);
  target.addEventListener("pointercancel", release);
  target.addEventListener("lostpointercapture", release);
}
