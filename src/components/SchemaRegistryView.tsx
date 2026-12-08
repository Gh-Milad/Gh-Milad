import { useState } from 'react';
import {
  CANONICAL_MODEL_CATALOG,
  GAP_RESOLUTION_AUDIT,
  type CanonicalModelDoc,
} from '../models/modelRegistry';

export function SchemaRegistryView() {
  const [selectedId, setSelectedId] = useState<string>(CANONICAL_MODEL_CATALOG[0].id);
  const [codeLang, setCodeLang] = useState<'pydantic' | 'typescript'>('pydantic');

  const selectedModel: CanonicalModelDoc =
    CANONICAL_MODEL_CATALOG.find((m) => m.id === selectedId) ?? CANONICAL_MODEL_CATALOG[0];

  return (
    <div className="space-y-10">
      {/* Canonical Schemas Browser */}
      <section aria-labelledby="schemas-heading">
        <div className="border-b border-[#E4E1D9] pb-4">
          <h1
            id="schemas-heading"
            className="text-2xl font-semibold tracking-tight text-[#161614]"
            style={{ textWrap: 'balance' }}
          >
            قراردادهای یکپارچه داده (Pydantic v2 و TypeScript)
          </h1>
          <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-[#5E5B53]">
            تمامی مدل‌های داده بین نوت‌بوک Colab، ابزار تلمتری WORLD OF YOU، Cloudflare KV و رابط وب روی یک قرارداد واحد هم‌تراز شده‌اند.
          </p>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left Model Selector List */}
          <div className="divide-y divide-[#EFECE4] overflow-hidden rounded-lg border border-[#E4E1D9] bg-white lg:col-span-4">
            {CANONICAL_MODEL_CATALOG.map((model) => {
              const isSelected = model.id === selectedModel.id;
              return (
                <button
                  key={model.id}
                  type="button"
                  onClick={() => setSelectedId(model.id)}
                  className={`block w-full cursor-pointer px-4 py-3.5 text-right transition-colors ${
                    isSelected ? 'bg-[#FAF9F6]' : 'hover:bg-[#FAF9F6]/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-[#275770]" dir="ltr">
                      {model.name}
                    </span>
                    {isSelected && (
                      <span className="text-[11px] font-medium text-[#161614]">انتخاب‌شده</span>
                    )}
                  </div>
                  <div className="mt-1 text-[11px] text-[#5E5B53]">{model.layer}</div>
                </button>
              );
            })}
          </div>

          {/* Right Model Detail & Code */}
          <div className="flex flex-col rounded-lg border border-[#E4E1D9] bg-white lg:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E4E1D9] bg-[#FAF9F6] px-5 py-3.5">
              <div>
                <h2 className="font-mono text-sm font-semibold text-[#161614]" dir="ltr">
                  {selectedModel.name}
                </h2>
                <p className="mt-0.5 text-xs text-[#5E5B53]">{selectedModel.layer}</p>
              </div>

              <div className="inline-flex rounded-md border border-[#E4E1D9] bg-[#EFECE4] p-0.5">
                <button
                  type="button"
                  onClick={() => setCodeLang('pydantic')}
                  className={`cursor-pointer whitespace-nowrap rounded px-3 py-1 text-xs font-medium transition-colors ${
                    codeLang === 'pydantic'
                      ? 'bg-white text-[#161614] shadow-xs'
                      : 'text-[#5E5B53] hover:text-[#161614]'
                  }`}
                >
                  Python (Pydantic v2)
                </button>
                <button
                  type="button"
                  onClick={() => setCodeLang('typescript')}
                  className={`cursor-pointer whitespace-nowrap rounded px-3 py-1 text-xs font-medium transition-colors ${
                    codeLang === 'typescript'
                      ? 'bg-white text-[#161614] shadow-xs'
                      : 'text-[#5E5B53] hover:text-[#161614]'
                  }`}
                >
                  TypeScript
                </button>
              </div>
            </div>

            <div className="space-y-4 p-5">
              <p className="text-sm leading-relaxed text-[#161614]">
                {selectedModel.purpose_fa}
              </p>

              <div className="space-y-1.5 border-t border-[#EFECE4] pt-3">
                <div className="text-xs font-medium text-[#5E5B53]">
                  تداخل‌های برطرف‌شده در این قرارداد:
                </div>
                <ul className="space-y-1 text-xs text-[#161614]">
                  {selectedModel.fixed_gaps.map((gap, i) => (
                    <li key={i} className="leading-relaxed">
                      • {gap}
                    </li>
                  ))}
                </ul>
              </div>

              <pre
                dir="ltr"
                className="max-h-[380px] overflow-auto rounded-md border border-[#E4E1D9] bg-[#FAF9F6] p-4 font-mono text-xs leading-relaxed text-[#161614]"
              >
                {codeLang === 'pydantic'
                  ? selectedModel.pydantic_definition
                  : selectedModel.ts_definition}
              </pre>
            </div>
          </div>
        </div>
      </section>

      {/* GAP & Syntax Bug Audit Table */}
      <section aria-labelledby="gap-audit-heading" className="border-t border-[#E4E1D9] pt-8">
        <h2 id="gap-audit-heading" className="text-xl font-semibold text-[#161614]">
          ممیزی تداخل‌ها و خطاهای برطرف‌شده (GAP Audit)
        </h2>
        <p className="mt-1 text-sm text-[#5E5B53]">
          مقایسه مستقیم باگ‌های کشف‌شده در نوت‌بوک و اسکریپت‌های قبلی با ساختار جدید مدل‌ها:
        </p>

        <div className="mt-4 overflow-x-auto rounded-lg border border-[#E4E1D9] bg-white">
          <table className="w-full border-collapse text-right text-sm">
            <thead>
              <tr className="border-b border-[#E4E1D9] bg-[#FAF9F6] text-xs font-medium text-[#5E5B53]">
                <th className="px-4 py-3">شناسه و عنوان</th>
                <th className="px-4 py-3">وضعیت قبلی (ناهمگام / خطادار)</th>
                <th className="px-4 py-3">استاندارد یکپارچه فعلی</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFECE4]">
              {GAP_RESOLUTION_AUDIT.map((gap) => (
                <tr key={gap.gap_id} className="align-top hover:bg-[#FAF9F6]">
                  <td className="px-4 py-3.5">
                    <div className="font-mono text-xs font-semibold text-[#B91C1C]" dir="ltr">
                      {gap.gap_id}
                    </div>
                    <div className="mt-1 text-xs font-medium text-[#161614]">
                      {gap.title_fa}
                    </div>
                  </td>
                  <td className="px-4 py-3.5 text-xs leading-relaxed text-[#5E5B53]">
                    {gap.broken_before}
                  </td>
                  <td className="px-4 py-3.5 text-xs leading-relaxed text-[#15803D]">
                    {gap.fixed_now}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
