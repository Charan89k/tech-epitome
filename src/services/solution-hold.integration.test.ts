import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";

import { isSolutionHeld } from "./solution-hold";

/** Contests here; exams are covered in campus.integration.test.ts. */
const tag = `hold${Date.now()}x${Math.floor(Math.random() * 1e6)}`;
const HOUR = 3_600_000;
const start = new Date(Date.now() + 24 * HOUR);
const end = new Date(start.getTime() + HOUR);
const at = (base: Date, ms: number) => new Date(base.getTime() + ms);
let adminId = "";
const problem = { id: "", slug: tag };

beforeAll(async () => {
  adminId = (
    await prisma.user.create({
      data: { email: `${tag}@techepitome.test` },
      select: { id: true },
    })
  ).id;
  problem.id = (
    await prisma.problem.create({
      data: {
        slug: tag,
        number: 900_000 + Math.floor(Math.random() * 90_000),
        title: "Held",
        difficulty: "EASY",
        status: "PUBLISHED",
      },
      select: { id: true },
    })
  ).id;
  await prisma.contest.create({
    data: {
      slug: tag,
      title: tag,
      description: "Fixture",
      startsAt: start,
      endsAt: end,
      createdById: adminId,
      problems: { create: [{ problemId: problem.id, order: 1 }] },
    },
  });
});

afterAll(async () => {
  await prisma.contest.deleteMany({ where: { slug: tag } });
  await prisma.problem.deleteMany({ where: { slug: tag } });
  await prisma.user.deleteMany({ where: { id: adminId } });
});

describe("isSolutionHeld", () => {
  it("holds a contest problem's solution only while the contest runs", async () => {
    expect(await isSolutionHeld(problem, at(start, -1000))).toBe(false);
    expect(await isSolutionHeld(problem, at(start, 1000))).toBe(true);
    expect(await isSolutionHeld(problem, at(end, -1000))).toBe(true);
    expect(await isSolutionHeld(problem, at(end, 1000))).toBe(false);
  });
});
