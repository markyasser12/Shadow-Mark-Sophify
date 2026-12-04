
(() => {
  "use strict";
  // Two themes only: dark and light. (An old saved "system" value falls back to dark.)
  const KEY = "shadow_mark_theme_v2";
  const root = document.documentElement;
  let mode = "dark";
  try { mode = localStorage.getItem(KEY) === "light" ? "light" : "dark"; } catch (e) {}

  function apply() {
    root.dataset.smTheme = mode;
    root.dataset.smThemeMode = mode;
    const button = document.getElementById("smThemeToggle");
    if (button) {
      button.textContent = mode === "light" ? "☀ LIGHT" : "☾ DARK";
      button.setAttribute("aria-label", "Color theme: " + mode + ". Activate to switch.");
      button.title = mode === "light" ? "Switch to dark mode" : "Switch to light mode";
    }
  }

  function mount() {
    if (document.getElementById("smThemeToggle")) { apply(); return; }
    const header = document.querySelector("header");
    if (!header) return;
    const host =
      header.querySelector(".header-actions") ||
      header.querySelector(".top-actions") ||
      header.querySelector(".nav-links") ||
      header.querySelector(".actions") ||
      header.querySelector(".bar") ||
      header;
    const button = document.createElement("button");
    button.id = "smThemeToggle";
    button.type = "button";
    button.addEventListener("click", () => {
      mode = mode === "dark" ? "light" : "dark";
      try { localStorage.setItem(KEY, mode); } catch (e) {}
      apply();
    });
    host.appendChild(button);
    apply();
  }

  // Apply before paint; mount only after the page structure is available.
  apply();
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mount, { once: true });
  } else {
    mount();
  }
})();
