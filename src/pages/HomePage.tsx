import { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowLeft, ChevronDown, Shield, Download, EyeOff, MessageSquareHeart } from 'lucide-react';
import { PlatformShell } from '../components/Layout';
import { OrnamentDivider } from '../components/Ornament';

const FAQ_ITEMS = [
  {
    q: 'هل إنشاء الصفحة مجاني؟',
    a: 'أيوه، المنصة مجانية حالياً بالكامل وبدون إعلانات أو رسوم خفية.',
  },
  {
    q: 'هل بتظهر صفحة الفقيد في بحث جوجل؟',
    a: 'لأ، مش بتظهر في نتائج البحث؛ بتظهر معاينتها بس لما تشارك الرابط على واتساب أو فيسبوك.',
  },
  {
    q: 'إزاي بتتفعّل الصفحة بعد ما أعملها؟',
    a: 'بنحفظها الأول قيد التفعيل حمايةً من الصفحات الوهمية، وبعد ما تخلّص راسلنا على واتساب وهنفعّلهالك.',
  },
  {
    q: 'طب لو الموقع أو الدومين وقف؟',
    a: 'مش بنوعد إن الاستضافة تفضل شغالة على طول، وعشان كده تقدر تحمّل نسخة كاملة على جهازك وتفتحها بدون إنترنت.',
  },
];

export function HomePage() {
  const { hash } = useLocation();

  useEffect(() => {
    if (hash === '#info') {
      const el = document.getElementById('info');
      if (el) {
        window.requestAnimationFrame(() => el.scrollIntoView({ behavior: 'smooth', block: 'start' }));
      }
    }
  }, [hash]);

  return (
    <PlatformShell maxWidthClass="max-w-6xl" showHeaderNav={false}>
      {/* Hero */}
      <section className="mx-auto max-w-3xl px-4 pb-12 pt-16 text-center sm:px-6 sm:pb-16 sm:pt-20">
        <p className="font-serif-ar mb-4 text-lg text-[var(--gold)]">
          ﴿ وَتَعَاوَنُوا عَلَى الْبِرِّ وَالتَّقْوَىٰ ﴾
        </p>
        <h1 className="font-serif-ar m-0 mb-6 text-[clamp(2rem,5vw,3rem)] font-bold leading-[1.25] text-[var(--ink)]">
          صفحة صدقة جارية لذكرى من تحب
        </h1>
        <p className="mx-auto mb-8 max-w-[54ch] text-balance text-base leading-[1.85] text-[var(--ink-muted)] sm:text-lg">
          مكان يجمع الدعاء والمواقف الطيبة لفقيدك، بخصوصية للعائلة وتقدر تحفظ نسخة بدون إنترنت.
        </p>
        <div className="flex flex-col items-center justify-center gap-4 sm:flex-row">
          <Link
            to="/studio"
            className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full border border-[var(--gold)] bg-[var(--gold)] px-8 text-base font-bold text-[var(--gold-ink)] no-underline transition-opacity hover:opacity-90 sm:w-auto"
          >
            <span>أنشئ صفحة صدقة جارية</span>
            <ArrowLeft className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
          </Link>
          <Link
            to="/demo"
            className="inline-flex min-h-[52px] w-full items-center justify-center rounded-full border border-[var(--border-control)] bg-transparent px-7 text-base font-medium text-[var(--ink-muted)] no-underline transition-colors hover:border-[var(--gold)] hover:text-[var(--ink)] sm:w-auto"
          >
            شاهد مثالاً حياً
          </Link>
        </div>
      </section>

      <div className="mx-auto max-w-4xl px-4 sm:px-6">
        <OrnamentDivider />
      </div>

      {/* Numbered Steps Strip */}
      <section aria-labelledby="steps-heading" className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
        <h2 id="steps-heading" className="font-serif-ar m-0 mb-8 text-center text-[clamp(1.5rem,3.6vw,1.9rem)] font-bold text-[var(--ink)]">
          كيف تُنشئ الصفحة؟
        </h2>
        <ol className="m-0 grid list-none grid-cols-1 gap-6 p-0 md:grid-cols-3">
          <li className="border-s-2 border-[var(--border-arch)] ps-6">
            <div className="mb-2 flex items-baseline gap-3">
              <span className="tabular-nums text-sm font-semibold text-[var(--gold)]">01</span>
              <h3 className="m-0 text-lg font-bold text-[var(--ink)]">أدخل البيانات</h3>
            </div>
            <p className="m-0 text-balance text-base leading-relaxed text-[var(--ink-muted)]">
              الاسم والتواريخ، بصورة اختيارية أو من غيرها.
            </p>
          </li>
          <li className="border-s-2 border-[var(--border-arch)] ps-6">
            <div className="mb-2 flex items-baseline gap-3">
              <span className="tabular-nums text-sm font-semibold text-[var(--gold)]">02</span>
              <h3 className="m-0 text-lg font-bold text-[var(--ink)]">فعّل بالواتساب</h3>
            </div>
            <p className="m-0 text-balance text-base leading-relaxed text-[var(--ink-muted)]">
              بعد ما تخلّص، راسلنا على واتساب وهنفعّلهالك.
            </p>
          </li>
          <li className="border-s-2 border-[var(--border-arch)] ps-6">
            <div className="mb-2 flex items-baseline gap-3">
              <span className="tabular-nums text-sm font-semibold text-[var(--gold)]">03</span>
              <h3 className="m-0 text-lg font-bold text-[var(--ink)]">شارك وتابع</h3>
            </div>
            <p className="m-0 text-balance text-base leading-relaxed text-[var(--ink-muted)]">
              ابعت الرابط للعائلة، واعتمد المشاركات واحفظ نسختك من لوحة الأسرة.
            </p>
          </li>
        </ol>
      </section>

      <div className="mx-auto max-w-4xl px-4 sm:px-6">
        <OrnamentDivider />
      </div>

      {/* Distinct Features List */}
      <section aria-labelledby="principles-heading" className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-12">
        <h2 id="principles-heading" className="font-serif-ar m-0 mb-8 text-center text-[clamp(1.5rem,3.6vw,1.9rem)] font-bold text-[var(--ink)]">
          ما الذي يميّز الصفحة؟
        </h2>
        <div className="grid grid-cols-1 gap-6 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 sm:grid-cols-2 sm:gap-8 sm:p-8">
          <div className="flex items-start gap-4">
            <EyeOff className="mt-1 h-5 w-5 shrink-0 text-[var(--gold)]" strokeWidth={1.7} aria-hidden="true" />
            <div>
              <h3 className="m-0 mb-1 text-base font-bold text-[var(--ink)]">مش ظاهرة في البحث</h3>
              <p className="m-0 text-sm leading-relaxed text-[var(--ink-muted)]">
                محدش بيوصلها غير بالرابط، ومعاينتها بتظهر لما تشاركه على واتساب وفيسبوك.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-4">
            <MessageSquareHeart className="mt-1 h-5 w-5 shrink-0 text-[var(--gold)]" strokeWidth={1.7} aria-hidden="true" />
            <div>
              <h3 className="m-0 mb-1 text-base font-bold text-[var(--ink)]">أدعية موثّقة وذكريات</h3>
              <p className="m-0 text-sm leading-relaxed text-[var(--ink-muted)]">
                مضبوطة للمذكر والمؤنث، وتاريخ ثابت لكل مشاركة.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-4">
            <Shield className="mt-1 h-5 w-5 shrink-0 text-[var(--gold)]" strokeWidth={1.7} aria-hidden="true" />
            <div>
              <h3 className="m-0 mb-1 text-base font-bold text-[var(--ink)]">مراجعة قبل النشر</h3>
              <p className="m-0 text-sm leading-relaxed text-[var(--ink-muted)]">
                أي مشاركة جديدة بتستنى موافقة الأسرة الأول قبل ما تظهر.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-4">
            <Download className="mt-1 h-5 w-5 shrink-0 text-[var(--gold)]" strokeWidth={1.7} aria-hidden="true" />
            <div>
              <h3 className="m-0 mb-1 text-base font-bold text-[var(--ink)]">نسخة بدون إنترنت</h3>
              <p className="m-0 text-sm leading-relaxed text-[var(--ink-muted)]">
                تقدر تحمّلها على جهازك وتفتحها في أي وقت.
              </p>
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-4xl px-4 sm:px-6">
        <OrnamentDivider />
      </div>

      {/* Merged Info Accordion: FAQ + Privacy + Terms */}
      <section id="info" aria-labelledby="info-heading" className="mx-auto max-w-3xl scroll-mt-8 px-4 pb-20 pt-8 sm:px-6">
        <h2 id="info-heading" className="font-serif-ar m-0 mb-8 text-center text-[clamp(1.5rem,3.6vw,1.9rem)] font-bold text-[var(--ink)]">
          معلومات تهمّك
        </h2>
        <div className="grid gap-4">
          <details className="group rounded-xl border border-[var(--border)] bg-[var(--surface)]" open={hash === '#info'}>
            <summary className="flex min-h-[56px] cursor-pointer list-none items-center justify-between gap-4 px-6 py-4 text-base font-bold text-[var(--ink)] [&::-webkit-details-marker]:hidden">
              <span>الأسئلة الشائعة</span>
              <ChevronDown
                className="h-5 w-5 shrink-0 text-[var(--gold)] transition-transform group-open:rotate-180"
                strokeWidth={1.8}
                aria-hidden="true"
              />
            </summary>
            <div className="grid gap-5 border-t border-[var(--border)] px-6 py-6">
              {FAQ_ITEMS.map((item) => (
                <div key={item.q}>
                  <h3 className="m-0 mb-1 text-base font-semibold text-[var(--ink)]">{item.q}</h3>
                  <p className="m-0 text-balance text-sm leading-relaxed text-[var(--ink-muted)] sm:text-base">{item.a}</p>
                </div>
              ))}
            </div>
          </details>

          <details className="group rounded-xl border border-[var(--border)] bg-[var(--surface)]">
            <summary className="flex min-h-[56px] cursor-pointer list-none items-center justify-between gap-4 px-6 py-4 text-base font-bold text-[var(--ink)] [&::-webkit-details-marker]:hidden">
              <span>سياسة الخصوصية</span>
              <ChevronDown
                className="h-5 w-5 shrink-0 text-[var(--gold)] transition-transform group-open:rotate-180"
                strokeWidth={1.8}
                aria-hidden="true"
              />
            </summary>
            <div className="grid gap-4 border-t border-[var(--border)] px-6 py-6 text-sm leading-[1.85] text-[var(--ink-muted)] sm:text-base">
              <p className="m-0">
                بنحتفظ بس بالبيانات اللازمة لعرض الصفحة (الاسم، السطر التعريفي الاختياري، النوع، التواريخ، الصورة الاختيارية، والمشاركات المعتمدة). مش بنطلب رقم تليفون منشئ الصفحة ولا بنبيع أو نشارك أي بيانات مع حد.
              </p>
              <p className="m-0">
                الزيارات والدعوات بتتحسب كأرقام يومية مجمّعة فقط من غير بيانات هوية الزوار، وصفحات العائلات مش بتظهر في نتائج البحث العامة.
              </p>
              <p className="m-0">
                الأسرة تقدر في أي وقت تعدّل البيانات، تشيل الصورة، تراجع المشاركات، تحمّل نسخة بدون إنترنت، أو تمسح الصفحة نهائياً.
              </p>
            </div>
          </details>

          <details className="group rounded-xl border border-[var(--border)] bg-[var(--surface)]">
            <summary className="flex min-h-[56px] cursor-pointer list-none items-center justify-between gap-4 px-6 py-4 text-base font-bold text-[var(--ink)] [&::-webkit-details-marker]:hidden">
              <span>الشروط والضوابط</span>
              <ChevronDown
                className="h-5 w-5 shrink-0 text-[var(--gold)] transition-transform group-open:rotate-180"
                strokeWidth={1.8}
                aria-hidden="true"
              />
            </summary>
            <div className="grid gap-4 border-t border-[var(--border)] px-6 py-6 text-sm leading-[1.85] text-[var(--ink-muted)] sm:text-base">
              <p className="m-0">
                المنصة لصفحات الذكرى والدعاء والصدقة الجارية فقط. الصفحات الجديدة بتتحفظ الأول قيد التفعيل حمايةً من الصفحات الوهمية، ومن حق الإدارة توقف أو تمسح أي محتوى مسيء.
              </p>
              <p className="m-0">
                المنصة شغالة حالياً باستضافة مجانية من غير وعد بالبقاء الدائم، عشان كده ننصح كل أسرة تحمّل نسخة بدون إنترنت وتحتفظ بيها على جهازها.
              </p>
              <p className="m-0">
                صاحب الصفحة مسؤول إن الأسرة موافقة على نشر الاسم أو الصورة الاختيارية، وكل مشاركة من الزوار بتتراجع قبل ما تنزل.
              </p>
            </div>
          </details>
        </div>
      </section>
    </PlatformShell>
  );
}
