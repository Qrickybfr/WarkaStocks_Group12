import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

describe("Frontend CI workflow", () => {
  it("runs npx next typegen before npx tsc --noEmit in frontend-ci", () => {
    const workflowPath = path.resolve(
      __dirname,
      "../../../.github/workflows/backend-ci.yml",
    );
    const content = readFileSync(workflowPath, "utf8");
    const frontendSection = content.split("  frontend-ci:")[1];
    expect(frontendSection).toBeDefined();

    const typegenIndex = frontendSection.indexOf("npx next typegen");
    const tscIndex = frontendSection.indexOf("npx tsc --noEmit");

    expect(typegenIndex).toBeGreaterThan(-1);
    expect(tscIndex).toBeGreaterThan(-1);
    expect(typegenIndex).toBeLessThan(tscIndex);
  });
});
