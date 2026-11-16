const assert = require("node:assert/strict");
const fs = require("node:fs");
const Module = require("node:module");
const path = require("node:path");
const test = require("node:test");
const ts = require("typescript");

const filename = path.resolve(__dirname, "../src/lib/navigation-loading.ts");
const compiled = new Module(filename, module);
compiled._compile(
  ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText,
  filename,
);
const {
  beginNavigationLoading,
  getNavigationLoadingSnapshot,
  getNavigationLoadingServerSnapshot,
  subscribeToNavigationLoading,
} = compiled.exports;

test("overlapping links and route fallbacks keep loading until the final pending source finishes", () => {
  const changes = [];
  const unsubscribe = subscribeToNavigationLoading(() => {
    changes.push(getNavigationLoadingSnapshot());
  });
  assert.equal(getNavigationLoadingSnapshot(), false);
  const finishLink = beginNavigationLoading();
  const finishRoute = beginNavigationLoading();
  assert.equal(getNavigationLoadingSnapshot(), true);
  finishLink();
  assert.equal(getNavigationLoadingSnapshot(), true);
  // Cleanup can run again without cancelling an unrelated pending route.
  finishLink();
  assert.equal(getNavigationLoadingSnapshot(), true);
  finishRoute();
  assert.equal(getNavigationLoadingSnapshot(), false);
  assert.deepEqual(changes, [true, false]);
  unsubscribe();
});

test("cancelled and failed navigations can clean up and a later navigation starts normally", async () => {
  const finishCancelled = beginNavigationLoading();
  finishCancelled();
  assert.equal(getNavigationLoadingSnapshot(), false);
  const finishFailed = beginNavigationLoading();
  await assert.rejects(async () => {
    try {
      throw new Error("Navigation failed");
    } finally {
      finishFailed();
    }
  });
  assert.equal(getNavigationLoadingSnapshot(), false);
  const finishNext = beginNavigationLoading();
  assert.equal(getNavigationLoadingSnapshot(), true);
  finishNext();
  assert.equal(getNavigationLoadingSnapshot(), false);
});

test("server rendering stays idle and unsubscribed listeners receive no further changes", () => {
  let changes = 0;
  const unsubscribe = subscribeToNavigationLoading(() => {
    changes++;
  });
  const finish = beginNavigationLoading();
  assert.equal(getNavigationLoadingServerSnapshot(), false);
  assert.equal(getNavigationLoadingSnapshot(), true);
  unsubscribe();
  finish();
  assert.equal(changes, 1);
  assert.equal(getNavigationLoadingSnapshot(), false);
});
