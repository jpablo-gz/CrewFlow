import { emptyBusiness, BusinessSchema } from "../../../src/business.mjs";
const KEY = "crewflow.business.v1";
export function loadProfile() {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY));
    if (!stored) return null;
    const profile = BusinessSchema.parse(stored);
    if (!profile.id) {
      profile.id = crypto.randomUUID();
      localStorage.setItem(KEY, JSON.stringify(profile));
    }
    return profile;
  } catch {
    return null;
  }
}
export function saveProfile(profile) {
  const value = BusinessSchema.parse(profile);
  if (!value.id) value.id = crypto.randomUUID();
  localStorage.setItem(KEY, JSON.stringify(value));
  return value;
}
export { emptyBusiness };
