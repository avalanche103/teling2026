import { getSession } from "@/lib/auth";
import { NewsManager } from "@/components/admin/NewsManager";
import { redirect } from "next/navigation";

export default async function AdminNewsPage() {
  const session = await getSession();

  if (!session || !["admin", "employee"].includes(session.user.role)) {
    redirect("/login");
  }

  return (
    <div>
      <h1 className="mb-2 text-3xl font-bold text-slate-900">Новости производителей</h1>
      <p className="mb-6 text-sm text-slate-500">
        RSS/HTML собирают черновики и полный текст статьи на teling.by. На сайт — только после
        «Опубликовать».
      </p>
      <NewsManager />
    </div>
  );
}
