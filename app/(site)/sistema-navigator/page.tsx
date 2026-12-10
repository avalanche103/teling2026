import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Система Навигатор | Телинг групп",
  description:
    "Система Навигатор от Лан Юнион — быстрый поиск соответствия розетки на рабочем месте номеру порта на патч-панели без тонового генератора.",
  openGraph: {
    title: "Система Навигатор",
    description:
      "Быстрый поиск соответствия коммуникационной розетки номеру порта на патч-панели.",
    images: ["https://lan-union.ru/images/Navigator_shema.jpg"],
  },
};

export default function SistemaNavigatorPage() {
  return (
    <main className="flex-1">
      <article className="mx-auto w-full max-w-3xl px-4 py-10 lg:px-6 lg:py-14">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          Лан Юнион
        </p>
        <h1 className="mt-3 text-3xl font-black tracking-tight text-black sm:text-4xl">
          Система Навигатор
        </h1>
        <p className="mt-4 text-lg text-black/75">
          Позволяет быстро найти соответствие коммуникационной розетки на
          рабочем месте — номеру порта на патч-панели.
        </p>

        <div className="mt-8 space-y-4 text-base leading-relaxed text-black/90">
          <p>
            В соответствии с нормами установки и обслуживания сетевых систем,
            важно обеспечить надлежащую маркировку компонентов кабельной системы
            и вести актуальный кабельный журнал. Однако на практике с течением
            времени маркировка может утратить свою четкость и стать
            неразборчивой, а IT-персонал может не всегда детально вести
            кабельный реестр.
          </p>
          <p>
            В результате, когда возникает необходимость, скажем, подключить
            новое рабочее место, часто приходится использовать такие инструменты,
            как тестеры или тон-генераторы. Конечно, этот процесс не отличается
            удобством и скоростью выполнения.
          </p>
          <p>
            Система Навигатор представляет собой инновационное решение для
            организации кабельных соединений, обеспечивая быстрый и точный поиск
            соответствия между коммуникационной розеткой и номером порта на
            патч-панели.
          </p>

          <h2 className="mt-10 text-2xl font-bold tracking-tight text-black">
            Преимущества системы Навигатор
          </h2>
          <ul className="list-disc space-y-1 pl-6">
            <li>Упрощение процесса идентификации портов</li>
            <li>Аккуратный вид телекоммуникационного шкафа</li>
            <li>Экономия времени и средств</li>
          </ul>

          <div className="mt-6 grid gap-4 sm:grid-cols-2 sm:items-start">
            <video
              className="w-full rounded-xl border border-slate-200 bg-slate-50"
              src="https://lan-union.ru/images/Navigator.mp4"
              controls
              playsInline
              preload="metadata"
            />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="https://lan-union.ru/images/Navigator_shema.jpg"
              alt="Схема работы системы Навигатор"
              className="w-full rounded-xl border border-slate-200 object-contain"
            />
          </div>

          <h2 className="mt-10 text-2xl font-bold tracking-tight text-black">
            Как работает система Навигатор
          </h2>
          <p>
            Просто подключите передатчик сигнала к розетке, чтобы найти
            соответствующую позицию на патч-панели. Это исключает необходимость в
            использовании тонового генератора и разделения связанных кабелей.
          </p>

          <h3 className="mt-8 text-xl font-bold tracking-tight text-black">
            Применение модулей Keystone
          </h3>
          <p>
            <Link
              href="/catalog/moduli_keystone"
              className="font-semibold underline underline-offset-4"
            >
              Модули Keystone с функциями системы Навигатор
            </Link>{" "}
            позволяют собирать СКС с индивидуальными параметрами. Для удобства
            подготовлены{" "}
            <Link
              href="/catalog/patch_paneli"
              className="font-semibold underline underline-offset-4"
            >
              комплекты
            </Link>
            , в которые входят наборная патч-панель и модули Keystone Навигатор.
          </p>
          <p>
            Система Навигатор — надёжный помощник в организации кабельных
            соединений. Благодаря ей телекоммуникационный шкаф сохраняет
            аккуратный вид, а подключение и обслуживание кабелей становятся
            проще и эффективнее.
          </p>
        </div>

        <p className="mt-12 border-t border-slate-200 pt-6">
          <Link
            href="/catalog/patch_paneli"
            className="text-sm font-semibold text-slate-700 underline-offset-4 hover:underline"
          >
            ← К патч-панелям в каталоге
          </Link>
        </p>
      </article>
    </main>
  );
}
