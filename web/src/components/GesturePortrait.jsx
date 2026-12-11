import { useEffect, useRef } from "react";
import { byId, portraitUrl } from "../lib/agents.js";
import { GESTURES } from "../lib/gestures.js";
import { useGesturesEnabled } from "../lib/motionPreference.js";

export default function GesturePortrait({ id, size, working = false, introduce = false, replay = false, hover = false, alt }) {
  const frame = useRef(null);
  const sprite = useRef(null);
  const cue = useRef(null);
  const gesture = GESTURES[id];
  const contractor = id === "contratista";
  const name = contractor ? "Contratista" : byId[id].nombre;
  const Tag = replay ? "button" : "span";
  const enabled = useGesturesEnabled();

  useEffect(() => {
    const root = frame.current;
    if (!enabled) return;
    let animations = [];

    function stop() {
      animations.forEach(animation => animation.cancel());
      animations = [];
    }

    function play() {
      stop();
      if (!sprite.current?.animate) return;
      // During work, leave the character resting between gestures.
      const duration = gesture.duration + (working ? 2600 : 0);
      const fraction = gesture.duration / duration;
      const timing = { duration, iterations: working ? Infinity : 1 };
      const poses = ["none", ...gesture.poses, "none"];
      const frames = poses.map((transform, index) => ({
        transform, offset: fraction * index / (poses.length - 1), easing: "ease-in-out",
      }));
      animations.push(sprite.current.animate(frames, timing));
      if (cue.current) {
        animations.push(cue.current.animate([
          { opacity: 0, transform: "translateY(20%) scale(.65)", offset: 0 },
          { opacity: 1, transform: "translateY(-5%) scale(1.05)", offset: .32 * fraction },
          { opacity: 1, transform: "translateY(-15%) scale(1)", offset: .62 * fraction },
          { opacity: 0, transform: "translateY(-50%) scale(.9)", offset: fraction },
        ], timing));
      }
    }

    // A link or tile owns navigation; its portrait never intercepts the click.
    const trigger = root.closest("button, a, label, .react-flow__node") || root;
    const keyboardClick = event => { if (event.detail === 0) play(); };
    trigger.addEventListener("pointerdown", play);
    trigger.addEventListener("click", keyboardClick);
    const focusPlay = () => { if (trigger.matches(":focus-visible")) play(); };
    if (hover) {
      trigger.addEventListener("pointerenter", play);
      trigger.addEventListener("focus", focusPlay);
    }
    if (working || introduce) play();
    return () => {
      stop();
      trigger.removeEventListener("pointerdown", play);
      trigger.removeEventListener("click", keyboardClick);
      trigger.removeEventListener("pointerenter", play);
      trigger.removeEventListener("focus", focusPlay);
    };
  }, [gesture, working, introduce, hover, enabled]);

  return (
    <Tag ref={frame} className="gesturePortrait" style={{ "--portrait-size": `${size}px` }}
      data-agent={id} data-working={working || undefined}
      {...(replay ? { type: "button", "aria-label": `Ver el gesto de ${name}` } : {})}>
      <img ref={sprite} src={contractor ? `${import.meta.env.BASE_URL}crewflow-mascot.webp` : portraitUrl(id)}
        width={size} height={size} draggable="false" alt={alt ?? name} style={{ transformOrigin: gesture.origin }} />
      {size >= 64 && <i ref={cue} className="gestureCue" aria-hidden="true">{gesture.cue}</i>}
    </Tag>
  );
}
