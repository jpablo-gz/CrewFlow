import { useSyncExternalStore } from "react";

const key = "crewflow.gestures";
const media = window.matchMedia("(prefers-reduced-motion: reduce)");
const listeners = new Set();
function read() {
  try { return localStorage.getItem(key) || "system"; }
  catch { return "system"; }
}
let preference = read();
const notify = () => listeners.forEach(listener => listener());
function sync(event) {
  if (event.key === key || event.key === null) {
    preference = read();
    notify();
  }
}
function subscribe(listener) {
  if (!listeners.size) {
    window.addEventListener("storage", sync);
    media.addEventListener("change", notify);
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (!listeners.size) {
      window.removeEventListener("storage", sync);
      media.removeEventListener("change", notify);
    }
  };
}
export function setGesturePreference(value) {
  preference = value;
  try { localStorage.setItem(key, value); } catch { /* Still applies in this tab. */ }
  notify();
}
export function useGesturePreference() {
  return useSyncExternalStore(subscribe, () => preference);
}
export function useGesturesEnabled() {
  return useSyncExternalStore(subscribe, () => preference === "on" || (preference === "system" && !media.matches));
}
