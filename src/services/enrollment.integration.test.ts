import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";

import { enrollInCourse, isEnrolled, leaveCourse } from "./enrollment";
import { getCourseProgress } from "./learner-activity";
import { completeChapter, startChapter } from "./learning-progress";

const tag = `enr-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
let learner = "";
const ids: Record<"live" | "draft", { course: string; chapter: string }> = {
  live: { course: "", chapter: "" },
  draft: { course: "", chapter: "" },
};

beforeAll(async () => {
  learner = (
    await prisma.user.create({
      data: { email: `${tag}@techepitome.test`, profile: { create: {} } },
      select: { id: true },
    })
  ).id;
  for (const [name, status] of [
    ["live", "PUBLISHED"],
    ["draft", "DRAFT"],
  ] as const) {
    const course = await prisma.course.create({
      data: {
        slug: `${tag}-${name}`,
        title: name,
        description: "Fixture",
        track: "DSA",
        status,
        sections: {
          create: {
            slug: "s",
            title: "S",
            order: 1,
            status: "PUBLISHED",
            chapters: {
              create: {
                slug: "c",
                title: "C",
                order: 1,
                status: "PUBLISHED",
                content: [],
              },
            },
          },
        },
      },
      select: { id: true, sections: { select: { chapters: { select: { id: true } } } } },
    });
    ids[name] = { course: course.id, chapter: course.sections[0]!.chapters[0]!.id };
  }
});

afterAll(async () => {
  await prisma.course.deleteMany({ where: { slug: { startsWith: tag } } });
  await prisma.user.deleteMany({ where: { id: learner } });
});

const shown = async () => (await getCourseProgress(learner)).map((c) => c.id);

describe("course enrolment", () => {
  it("puts a course on the dashboard before any lesson is opened, once", async () => {
    expect(await enrollInCourse(learner, ids.live.course)).toBe(true);
    expect(await enrollInCourse(learner, ids.live.course)).toBe(true);
    expect(await shown()).toEqual([ids.live.course]);
    expect((await getCourseProgress(learner))[0]).toMatchObject({
      completed: 0,
      total: 1,
    });
  });

  it("refuses an unpublished or unknown course", async () => {
    expect(await enrollInCourse(learner, ids.draft.course)).toBe(false);
    expect(await enrollInCourse(learner, "missing")).toBe(false);
    expect(await isEnrolled(learner, ids.draft.course)).toBe(false);
  });

  it("enrols on the first lesson opened, but not again after leaving", async () => {
    await leaveCourse(learner, ids.live.course);
    await startChapter(learner, ids.live.chapter);
    expect(await isEnrolled(learner, ids.live.course)).toBe(true);

    await leaveCourse(learner, ids.live.course);
    await startChapter(learner, ids.live.chapter);
    expect(await shown()).toEqual([]);
  });

  it("keeps progress when a learner leaves and comes back", async () => {
    await completeChapter(learner, ids.live.chapter);
    await leaveCourse(learner, ids.live.course);
    await enrollInCourse(learner, ids.live.course);
    expect((await getCourseProgress(learner))[0]).toMatchObject({ completed: 1 });
  });
});
