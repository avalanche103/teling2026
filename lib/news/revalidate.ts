import { revalidatePath } from "next/cache";
import { newsPath } from "./slug";

/** Bust Full Route Cache for public news surfaces after admin edits. */
export function revalidateNewsPaths(slug?: string | null): void {
  revalidatePath("/");
  revalidatePath("/news");
  if (slug?.trim()) {
    revalidatePath(newsPath({ slug: slug.trim() }));
  }
}
