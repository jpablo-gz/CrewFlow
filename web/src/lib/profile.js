import { emptyBusiness, BusinessSchema } from "../../../src/business.mjs";
const KEY = "crewflow.business.v1";
export function loadProfile() {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY));
    if (!stored) return null;
    return BusinessSchema.parse(stored);
  } catch {
    return null;
  }
}
export function saveProfile(profile) {
  const value = BusinessSchema.parse(profile);
  localStorage.setItem(KEY, JSON.stringify(value));
  return value;
}
export { emptyBusiness };
