import type { AppearanceConfig } from "@/data/types";

const safe = (value: string, pattern: RegExp) => (pattern.test(value) ? value : null);
const color = (value: string) => safe(value.trim(), /^[#a-zA-Z0-9 .,%()/-]{1,80}$/);
const font = (value: string) => safe(value, /^[\w -]{1,60}$/);

/** Cores e fontes do painel, já no HTML do servidor para a página não piscar ao abrir. */
export function AppearanceStyle({ appearance }: { appearance: AppearanceConfig }) {
  const radius = safe(appearance.radius, /^[\d.]{1,8}$/);
  const display = font(appearance.fontDisplay);
  const sans = font(appearance.fontSans);
  const rules = {
    "--primary": color(appearance.primary),
    "--secondary": color(appearance.secondary),
    "--background": color(appearance.background),
    "--button-color": color(appearance.buttonColor),
    "--radius": radius && `${radius}rem`,
    "--font-display-family":
      display && `"${display}", "Manrope", ui-sans-serif, system-ui, sans-serif`,
    "--font-sans-family": sans && `"${sans}", "Inter", ui-sans-serif, system-ui, sans-serif`,
  };
  const css = Object.entries(rules)
    .filter(([, value]) => value)
    .map(([name, value]) => `${name}:${value}`)
    .join(";");
  return <style dangerouslySetInnerHTML={{ __html: `:root{${css}}` }} />;
}
