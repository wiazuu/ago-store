import Axe from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

/** Falha se o axe encontrar problema sério ou crítico de WCAG 2.2 AA na tela aberta. */
export async function expectAccessible(page: Page, where: string) {
  const { violations } = await new Axe({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  const serious = violations
    .filter((item) => item.impact === "serious" || item.impact === "critical")
    .map((item) => `${item.id}: ${item.nodes[0]?.target.join(" ")}`);
  expect(serious, where).toEqual([]);
}
