import { LanUnionManager } from "@/components/admin/LanUnionManager";
import { requireSession } from "@/lib/auth";

export default async function LanUnionAdminPage() {
  await requireSession(["admin", "employee"]);
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-black text-slate-900">Lan Union</h1>
        <p className="mt-1 text-sm text-slate-500">
          Медная СКС: прайс RUB→BYN, сроки по статусу, enrich с lan-union.ru
        </p>
      </div>
      <LanUnionManager />
    </div>
  );
}
