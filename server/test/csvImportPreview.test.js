import { sharedClientImports } from "./helpers/clientImports.js";
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
const requireClient = createRequire(
  new URL("../../client/package.json", import.meta.url),
);
const React = requireClient("react");
const { renderToString } = requireClient("react-dom/server");
const { transform } = requireClient("esbuild");
async function load(name, imports = {}) {
  const raw = await readFile(
    new URL(
      `../../client/src/components/accounts/${name}.jsx`,
      import.meta.url,
    ),
    "utf8",
  );
  const body = raw
    .replace(/^import.*$/gm, "")
    .replace("export default function", "function");
  const compiled = await transform(body, { loader: "jsx", jsx: "transform" });
  return new Function(
    "React",
    ...Object.keys({ ...sharedClientImports, ...imports }),
    `${compiled.code}; return ${name};`,
  )(React, ...Object.values({ ...sharedClientImports, ...imports }));
}
test("preview summarizes readiness and keeps all identity details and validation errors", async () => {
  const CSVErrorTable = await load("CSVErrorTable");
  const Component = await load("CSVValidationPreview", { CSVErrorTable });
  for (const valid of [true, false]) {
    const preview = {
      expiresAt: new Date(Date.now() + 60000).toISOString(),
      canConfirm: valid,
      status: "validated",
      summary: {
        totalRows: 1,
        validRows: valid ? 1 : 0,
        invalidRows: valid ? 0 : 1,
        duplicateRows: valid ? 0 : 1,
      },
      rows: [
        {
          dataRowNumber: 1,
          rowNumber: 2,
          endLineNumber: 2,
          institutional_id: "0001",
          fullName: "Juan Santos",
          first_name: "Juan",
          middle_name: "River",
          last_name: "Santos",
          official_email: "j@student.hau.edu.ph",
          role: "student",
          valid,
          errors: valid ? [] : [{ message: "ID conflict" }],
        },
      ],
    };
    const html = renderToString(React.createElement(Component, { preview }));
    assert.match(html, /0001/);
    assert.match(html, /Juan River Santos/);
    assert.match(html, /j@student.hau.edu.ph/);
    if (valid) {
      assert.match(html, /1 account ready to import/);
    } else {
      assert.match(html, /ID conflict/);
      assert.match(html, /duplicate or conflicting accounts/);
    }
    assert.doesNotMatch(html, /password/i);
    assert.doesNotMatch(html, /<button/);
  }
});
