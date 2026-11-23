"use server";

import { revalidatePath } from "next/cache";
import {
  addNarocniki,
  deleteNarocnik,
  sendBulkNotification,
  updateNarocnik,
  type AddNarocnikInput,
  type NotificationAudience,
} from "@/lib/data/narocniki";
import type { ObvescanjeEntry } from "@/components/admin/ObvescanjeTable";

export async function addNarocnikiAction(
  entries: AddNarocnikInput[],
): Promise<{ error: string } | { entries: ObvescanjeEntry[] }> {
  const result = await addNarocniki(entries);
  if (!("error" in result)) revalidatePath("/admin/obvescanje");
  return result;
}

export async function deleteNarocnikAction(id: string): Promise<{ error?: string }> {
  const result = await deleteNarocnik(id);
  if (!result.error) revalidatePath("/admin/obvescanje");
  return result;
}

export async function updateNarocnikAction(
  id: string,
  input: { name: string; email: string; phone: string; source: string },
): Promise<{ error?: string }> {
  const result = await updateNarocnik(id, input);
  if (!result.error) revalidatePath("/admin/obvescanje");
  return result;
}

export async function sendBulkNotificationAction(
  audience: NotificationAudience,
  terminSlugs: string[],
  sendId: string,
  skipIds: string[],
): Promise<
  | { sent: number; failed: number; processed: number; remaining: number; failedIds: string[] }
  | { error: string; resumable: boolean }
> {
  const result = await sendBulkNotification({ audience, terminSlugs, sendId, skipIds });
  if (!("error" in result)) revalidatePath("/admin/obvescanje");
  return result;
}
