/**
 * Dark and light. The page follows the system until someone presses `[data-lights]`, and follows it again once they go
 * back to what the system says. It runs in the head, before the first paint, and without React: 404.html has none.
 * The address bar colours are `--stage` from styles.css.
 */
export const lightsScript = `(() => {
  const root = document.documentElement;
  const system = matchMedia("(prefers-color-scheme: light)");
  const bar = document.head.appendChild(document.createElement("meta"));
  bar.name = "theme-color";
  let chosen = null;
  try {
    const saved = localStorage.getItem("theme");
    if (saved === "light" || saved === "dark") chosen = saved;
  } catch {}
  const systemTheme = () => (system.matches ? "light" : "dark");
  const show = () => {
    root.dataset.theme = chosen ?? systemTheme();
    bar.content = root.dataset.theme === "light" ? "#f6d5d3" : "#3a0910";
  };
  show();
  system.addEventListener("change", show);
  document.addEventListener("click", (event) => {
    if (!event.target.closest("[data-lights]")) return;
    const next = root.dataset.theme === "light" ? "dark" : "light";
    chosen = next === systemTheme() ? null : next;
    try {
      if (chosen) localStorage.setItem("theme", chosen);
      else localStorage.removeItem("theme");
    } catch {}
    show();
  });
})()`;
