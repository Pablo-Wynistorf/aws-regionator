/**
 * Copies text to the clipboard, with a fallback for non-HTTPS pages.
 * @param {string} text
 * @returns {Promise<boolean>} True when the copy worked.
 */
export async function copyToClipboard(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  }
}

/**
 * Reads a saved on/off flag from localStorage.
 * @param {string} key
 * @returns {boolean}
 */
export function readFlag(key) {
  try {
    return window.localStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}

/**
 * Saves an on/off flag to localStorage. Storage can be blocked (private mode), which only loses the preference.
 * @param {string} key
 * @param {boolean} value
 */
export function writeFlag(key, value) {
  try {
    window.localStorage.setItem(key, value ? "1" : "0");
  } catch {
    console.warn(`Could not save preference ${key}`);
  }
}

/**
 * Reports whether the user asked the OS for less motion.
 * @returns {boolean}
 */
export function prefersReducedMotion() {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}
