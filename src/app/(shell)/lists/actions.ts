"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireUser } from "@/lib/auth/session";
import {
  addProblemToList,
  createProblemList,
  deleteProblemList,
  duplicateProblemList,
  removeProblemFromList,
  reorderProblemListItem,
  updateProblemList,
} from "@/services/problem-lists";

export async function createListAction(formData: FormData) {
  const user = await requireUser("/lists");
  const title = String(formData.get("title") ?? "");
  const description = String(formData.get("description") ?? "");
  const isPublic = formData.get("isPublic") === "on" || formData.get("isPublic") === "true";

  const created = await createProblemList({
    userId: user.id,
    title,
    description,
    isPublic,
  });
  revalidatePath("/lists");
  redirect(`/lists/${created.slug}`);
}

export async function updateListAction(listId: string, slug: string, formData: FormData) {
  const user = await requireUser(`/lists/${slug}`);
  await updateProblemList({
    listId,
    userId: user.id,
    title: String(formData.get("title") ?? ""),
    description: String(formData.get("description") ?? ""),
    isPublic: formData.get("isPublic") === "on" || formData.get("isPublic") === "true",
  });
  revalidatePath(`/lists/${slug}`);
  revalidatePath("/lists");
}

export async function deleteListAction(listId: string) {
  const user = await requireUser("/lists");
  await deleteProblemList(listId, user.id);
  revalidatePath("/lists");
  redirect("/lists");
}

export async function toggleProblemInListAction(params: {
  listId: string;
  problemId: string;
  add: boolean;
  path?: string;
}) {
  const user = await requireUser(params.path ?? "/problems");
  if (params.add) {
    await addProblemToList(params.listId, user.id, params.problemId);
  } else {
    await removeProblemFromList(params.listId, user.id, params.problemId);
  }
  revalidatePath("/lists");
  if (params.path) revalidatePath(params.path);
}

export async function quickCreateAndAddAction(params: {
  title: string;
  problemId: string;
  path?: string;
}) {
  const user = await requireUser(params.path ?? "/problems");
  const created = await createProblemList({
    userId: user.id,
    title: params.title,
    isPublic: false,
  });
  await addProblemToList(created.id, user.id, params.problemId);
  revalidatePath("/lists");
  if (params.path) revalidatePath(params.path);
  return { id: created.id, title: created.title, slug: created.slug };
}

export async function removeItemFromListAction(
  listId: string,
  slug: string,
  problemId: string
) {
  const user = await requireUser(`/lists/${slug}`);
  await removeProblemFromList(listId, user.id, problemId);
  revalidatePath(`/lists/${slug}`);
  revalidatePath("/lists");
}

export async function reorderItemAction(
  listId: string,
  slug: string,
  problemId: string,
  direction: "up" | "down"
) {
  const user = await requireUser(`/lists/${slug}`);
  await reorderProblemListItem(listId, user.id, problemId, direction);
  revalidatePath(`/lists/${slug}`);
}

export async function duplicateListAction(sourceSlug: string) {
  const user = await requireUser(`/lists/${sourceSlug}`);
  const copy = await duplicateProblemList(sourceSlug, user.id);
  revalidatePath("/lists");
  redirect(`/lists/${copy.slug}`);
}
