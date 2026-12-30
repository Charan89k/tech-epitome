import type {
  CmsQuestionType,
  ContentDestination,
  Difficulty,
} from "@/generated/prisma/enums";
import {
  ALL_DESTINATIONS,
  ALL_QUESTION_TYPES,
  createCmsQuestionSchema,
  evaluateQuestionQuality,
  type CreateCmsQuestionInput,
} from "@/lib/cms/questions";

/**
 * Pure RFC-4180-compatible CSV parser, JSON importer, validator, duplicate
 * detector, and template generator for Question CMS bulk import/export.
 *
 * Invalid rows are NEVER silently dropped: every row yields an explicit
 * outcome (`valid`, `duplicate`, or `invalid` with field-level errors).
 */

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\n") {
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      cell = "";
    } else if (ch === "\r") {
      // handled with \n
    } else {
      cell += ch;
    }
  }

  row.push(cell.trim());
  if (row.some((c) => c.length > 0)) rows.push(row);
  return rows;
}

export type ImportPreviewRow = {
  rowNumber: number;
  title: string;
  type: string;
  status: "valid" | "duplicate" | "invalid";
  errors: string[];
  warnings: string[];
  parsed: CreateCmsQuestionInput | null;
};

export type ImportPreviewResult = {
  format: "csv" | "json";
  totalRows: number;
  validCount: number;
  duplicateCount: number;
  failedCount: number;
  rows: ImportPreviewRow[];
};

const VALID_TYPES = new Set<string>(ALL_QUESTION_TYPES);
const VALID_DEST = new Set<string>(ALL_DESTINATIONS);
const VALID_DIFF = new Set<string>(["EASY", "MEDIUM", "HARD"]);

function splitList(raw: string | undefined, sep = "|"): string[] {
  if (!raw) return [];
  return raw
    .split(sep)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Parses and validates bulk import text against existing normalized titles. */
export function parseAndValidateImport(params: {
  format: "csv" | "json";
  raw: string;
  existingTitles?: Iterable<string>;
}): ImportPreviewResult {
  const seen = new Set<string>(
    [...(params.existingTitles ?? [])].map((t) => t.trim().toLowerCase())
  );

  const candidates: { rowNumber: number; rawObj: Record<string, unknown> }[] = [];

  if (params.format === "json") {
    let parsed: unknown;
    try {
      parsed = JSON.parse(params.raw);
    } catch {
      return {
        format: "json",
        totalRows: 1,
        validCount: 0,
        duplicateCount: 0,
        failedCount: 1,
        rows: [
          {
            rowNumber: 1,
            title: "(JSON parse error)",
            type: "—",
            status: "invalid",
            errors: ["Malformed JSON file."],
            warnings: [],
            parsed: null,
          },
        ],
      };
    }

    const list = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === "object" && "questions" in parsed && Array.isArray((parsed as { questions: unknown }).questions)
        ? (parsed as { questions: unknown[] }).questions
        : [];

    if (list.length === 0) {
      return {
        format: "json",
        totalRows: 0,
        validCount: 0,
        duplicateCount: 0,
        failedCount: 1,
        rows: [
          {
            rowNumber: 1,
            title: "(empty)",
            type: "—",
            status: "invalid",
            errors: ["Expected a non-empty JSON array or { questions: [...] } object."],
            warnings: [],
            parsed: null,
          },
        ],
      };
    }

    list.forEach((item, idx) => {
      candidates.push({
        rowNumber: idx + 1,
        rawObj: item && typeof item === "object" ? (item as Record<string, unknown>) : {},
      });
    });
  } else {
    const matrix = parseCsv(params.raw);
    if (matrix.length < 2) {
      return {
        format: "csv",
        totalRows: 0,
        validCount: 0,
        duplicateCount: 0,
        failedCount: 1,
        rows: [
          {
            rowNumber: 1,
            title: "(empty)",
            type: "—",
            status: "invalid",
            errors: ["CSV must contain a header row and at least one data row."],
            warnings: [],
            parsed: null,
          },
        ],
      };
    }

    const headers = matrix[0]!.map((h) => h.trim().toLowerCase());
    for (let i = 1; i < matrix.length; i++) {
      const cells = matrix[i]!;
      const get = (name: string) => {
        const idx = headers.indexOf(name);
        return idx >= 0 ? (cells[idx] ?? "").trim() : "";
      };

      const options = splitList(get("options")).map((text, idx) => ({
        id: String.fromCharCode(65 + idx),
        text,
      }));
      const destinationsRaw = splitList(get("destinations")).filter((d) =>
        VALID_DEST.has(d)
      ) as ContentDestination[];
      const diffRaw = get("difficulty").toUpperCase();
      const typeRaw = get("type").toUpperCase();

      candidates.push({
        rowNumber: i + 1,
        rawObj: {
          type: VALID_TYPES.has(typeRaw) ? (typeRaw as CmsQuestionType) : typeRaw,
          title: get("title"),
          difficulty: VALID_DIFF.has(diffRaw) ? (diffRaw as Difficulty) : "MEDIUM",
          destinations: destinationsRaw.length > 0 ? destinationsRaw : ["PRIVATE_DRAFT"],
          statement: get("statement"),
          explanation: get("explanation") || null,
          tags: splitList(get("tags")),
          marks: Number.parseInt(get("marks") || "1", 10) || 1,
          negativeMarks: Number.parseFloat(get("negativemarks") || "0") || 0,
          source: get("source") || "Original",
          options: options.length > 0 ? options : undefined,
          correctOptionIds: splitList(get("correctoptionids")),
          expectedTextAnswer: get("expectedtextanswer") || null,
        },
      });
    }
  }

  const rows: ImportPreviewRow[] = [];
  let validCount = 0;
  let duplicateCount = 0;
  let failedCount = 0;

  for (const { rowNumber, rawObj } of candidates) {
    const titleStr = typeof rawObj.title === "string" ? rawObj.title.trim() : "";
    const typeStr = typeof rawObj.type === "string" ? rawObj.type : "—";

    const validated = createCmsQuestionSchema.safeParse(rawObj);
    if (!validated.success) {
      failedCount += 1;
      rows.push({
        rowNumber,
        title: titleStr || "(untitled)",
        type: typeStr,
        status: "invalid",
        errors: validated.error.issues.map(
          (issue) => `${issue.path.join(".") || "row"}: ${issue.message}`
        ),
        warnings: [],
        parsed: null,
      });
      continue;
    }

    const input = validated.data;
    const key = input.title.trim().toLowerCase();
    if (seen.has(key)) {
      duplicateCount += 1;
      rows.push({
        rowNumber,
        title: input.title,
        type: input.type,
        status: "duplicate",
        errors: ["A question with this title already exists."],
        warnings: [],
        parsed: null,
      });
      continue;
    }

    const quality = evaluateQuestionQuality(input);
    if (quality.errors.length > 0) {
      failedCount += 1;
      rows.push({
        rowNumber,
        title: input.title,
        type: input.type,
        status: "invalid",
        errors: quality.errors,
        warnings: quality.warnings,
        parsed: null,
      });
      continue;
    }

    seen.add(key);
    validCount += 1;
    rows.push({
      rowNumber,
      title: input.title,
      type: input.type,
      status: "valid",
      errors: [],
      warnings: quality.warnings,
      parsed: input,
    });
  }

  return {
    format: params.format,
    totalRows: candidates.length,
    validCount,
    duplicateCount,
    failedCount,
    rows,
  };
}

export const CSV_IMPORT_TEMPLATE = [
  "type,title,difficulty,destinations,statement,options,correctOptionIds,explanation,tags,marks,negativeMarks,source",
  'MCQ_SINGLE,"Time complexity of binary search",EASY,LEARN_FREE,"What is the worst-case time complexity of binary search on a sorted array?","O(1)|O(log n)|O(n)|O(n log n)",B,"Each step halves the remaining search space.","binary-search|complexity",1,0.25,Original',
  'APTITUDE,"Simple percentage increase",EASY,LEARN_FREE|CAMPUS_GLOBAL,"A value rises from 200 to 250. What is the percentage increase?","20%|25%|30%|50%",B,"Increase is 50 / 200 = 25%.","percentages",1,0,Original',
].join("\n");

export const JSON_IMPORT_TEMPLATE = JSON.stringify(
  {
    questions: [
      {
        type: "CODING",
        title: "Sum of Unique Elements in Rust",
        difficulty: "EASY",
        destinations: ["LEARN_PAID", "CAMPUS_GLOBAL"],
        statement: "Given a list of integers, return the sum of all elements that appear exactly once.",
        inputFormat: "First line contains n; second line contains n space-separated integers.",
        outputFormat: "Single integer representing the sum of unique elements.",
        constraints: ["1 <= n <= 10^5", "-10^4 <= nums[i] <= 10^4"],
        languages: ["rust", "python", "cpp"],
        starterCode: {
          rust: "pub fn sum_unique(nums: Vec<i32>) -> i32 {\n    // TODO\n    0\n}",
          python: "def sum_unique(nums: list[int]) -> int:\n    pass",
        },
        hints: ["Count occurrences using a HashMap first."],
        explanation: "Build a frequency map in O(n), then sum keys with count == 1.",
        tags: ["hashing", "rust"],
        marks: 10,
        negativeMarks: 0,
        timeLimitMs: 2000,
        memoryLimitMb: 256,
        testCases: [
          { input: "4\n1 2 3 2", expectedOutput: "4", isHidden: false, weight: 1 },
          { input: "5\n1 1 1 1 1", expectedOutput: "0", isHidden: true, weight: 2 },
        ],
      },
    ],
  },
  null,
  2
);
