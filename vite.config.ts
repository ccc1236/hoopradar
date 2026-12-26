import { defineConfig } from "vite";
import { crx } from "@crxjs/vite-plugin";
import { configDefaults } from "vitest/config";
import manifest from "./manifest.json" with { type: "json" };

export default defineConfig({
  plugins: [crx({ manifest })],
  // No modulepreload hints: they land in Yahoo's page as /assets/*.js and 404 there.
  build: { modulePreload: false, rollupOptions: { input: {} } },
  test: {
    globals: true,
    environment: "node",
    setupFiles: ["./test/setup.ts"],
    // Session worktrees live under .claude/ and carry their own copy of the tests.
    exclude: [...configDefaults.exclude, ".claude/**"],
    environmentMatchGlobs: [
      ["test/unit/yahooScrape.test.ts", "jsdom"],
      ["test/unit/pages.*.test.ts", "jsdom"],
      ["test/unit/filterBar.test.ts", "jsdom"],
      ["test/unit/injectColumns.test.ts", "jsdom"],
      ["test/unit/spider-chart.test.ts", "jsdom"],
      ["test/unit/vs-spinner.test.ts", "jsdom"],
      ["test/unit/spider-tooltip.test.ts", "jsdom"],
      ["test/unit/myTeamTab.test.ts", "jsdom"],
      ["test/unit/wrong-tab-banner.test.ts", "jsdom"],
      ["test/unit/radar-fonts.test.ts", "jsdom"],
      ["test/unit/moves-table.test.ts", "jsdom"],
      ["test/unit/radar-glide.test.ts", "jsdom"],
      ["test/unit/share-*.test.ts", "jsdom"],
      ["test/unit/matchupPage.test.ts", "jsdom"],
      ["test/unit/matchup-panel.test.ts", "jsdom"],
    ],
  },
});
