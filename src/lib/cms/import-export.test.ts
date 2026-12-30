import { describe, expect, it } from "vitest";

import {
  CSV_IMPORT_TEMPLATE,
  JSON_IMPORT_TEMPLATE,
  parseAndValidateImport,
  parseCsv,
} from "./import-export";

describe("parseCsv", () => {
  it("handles quoted fields with commas and escaped quotes", () => {
    const rows = parseCsv('a,b\n"hello, world","say ""hi"""');
    expect(rows).toEqual([
      ["a", "b"],
      ["hello, world", 'say "hi"'],
    ]);
  });
});

describe("parseAndValidateImport", () => {
  it("validates the built-in CSV template cleanly", () => {
    const result = parseAndValidateImport({ format: "csv", raw: CSV_IMPORT_TEMPLATE });
    expect(result.validCount).toBe(2);
    expect(result.failedCount).toBe(0);
    expect(result.duplicateCount).toBe(0);
  });

  it("validates the built-in JSON coding (Rust) template cleanly", () => {
    const result = parseAndValidateImport({ format: "json", raw: JSON_IMPORT_TEMPLATE });
    expect(result.validCount).toBe(1);
    expect(result.failedCount).toBe(0);
    expect(result.rows[0]?.parsed?.languages).toContain("rust");
  });

  it("detects duplicates and reports invalid rows without silently skipping them", () => {
    const raw = JSON.stringify([
      {
        type: "MCQ_SINGLE",
        title: "Existing Question",
        statement: "Already exists in DB?",
        options: [{ id: "A", text: "Yes" }, { id: "B", text: "No" }],
        correctOptionIds: ["A"],
      },
      {
        type: "CODING",
        title: "Broken Coding Question",
        statement: "Missing test cases completely.",
        testCases: [],
      },
    ]);

    const result = parseAndValidateImport({
      format: "json",
      raw,
      existingTitles: ["existing question"],
    });
    expect(result.totalRows).toBe(2);
    expect(result.duplicateCount).toBe(1);
    expect(result.failedCount).toBe(1);
    expect(result.validCount).toBe(0);
  });
});
