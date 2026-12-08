import { useState } from 'react';
import { CANONICAL_PYTHON_MODELS_FILE } from '../models/pythonExport';

export function CanonicalExportView() {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(CANONICAL_PYTHON_MODELS_FILE);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const handleDownload = () => {
    const blob = new Blob([CANONICAL_PYTHON_MODELS_FILE], {
      type: 'text/x-python;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'team_assistance_models.py';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E4E1D9] pb-4">
        <div>
          <h1
            className="text-2xl font-semibold tracking-tight text-[#161614]"
            style={{ textWrap: 'balance' }}
          >
            ماژول یکپارچه پایتون (آماده استفاده در Colab و GitHub Actions)
          </h1>
          <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-[#5E5B53]">
            فایل <span className="font-mono text-xs text-[#275770]" dir="ltr">team_assistance_models.py</span> نسخه تمیز، بدون خطای نحوی و منطبق با Pydantic v2 است که تمامی مدل‌های Tenant، BrandFrame، Ingestion، HandoffPacket، خروجی ۳ متخصص، ممیزی کلمات و تابع تک‌فراخوانی <span className="font-mono text-xs" dir="ltr">ask_gemini()</span> را در یک جا جمع کرده است.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleCopy}
            className="cursor-pointer whitespace-nowrap rounded-md border border-[#E4E1D9] bg-white px-4 py-2 text-xs font-medium text-[#161614] transition-colors hover:bg-[#EFECE4]"
          >
            {copied ? 'کپی شد' : 'کپی کامل کد پایتون'}
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="cursor-pointer whitespace-nowrap rounded-md bg-[#275770] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#1D4357]"
          >
            دانلود team_assistance_models.py
          </button>
        </div>
      </div>

      <div className="overflow-hidden rounded-lg border border-[#E4E1D9] bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E4E1D9] bg-[#FAF9F6] px-4 py-2.5 text-xs text-[#5E5B53]">
          <span className="font-mono font-medium text-[#161614]" dir="ltr">
            team_assistance_models.py
          </span>
          <span className="font-mono tabular-nums" dir="ltr">
            {CANONICAL_PYTHON_MODELS_FILE.split('\n').length} lines · 0 LLM tokens on import
          </span>
        </div>
        <pre
          dir="ltr"
          className="max-h-[620px] overflow-auto bg-[#FAF9F6] p-5 font-mono text-xs leading-relaxed text-[#161614]"
        >
          {CANONICAL_PYTHON_MODELS_FILE}
        </pre>
      </div>
    </div>
  );
}
