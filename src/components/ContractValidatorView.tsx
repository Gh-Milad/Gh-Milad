import { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  clearCachedToken,
  getAccessToken,
  googleSignIn,
  initAuth,
  logout,
} from '../lib/driveAuth';
import {
  DEFAULT_FOLDER_ID,
  DriveAuthError,
  fetchFilePreviewText,
  FOLDER_MIME_TYPE,
  listFolderFiles,
  type DriveFileItem,
} from '../lib/driveApi';
import {
  REQUIRED_BRAND_KEYS,
  validateAndNormalizePayload,
  validateBrandFrame,
  validateWordCountCompliance,
  type BrandFrame,
  type TenantKey,
} from '../models/canonicalSchemas';
import {
  HUNA_BRAND_FRAME,
  PARENT_BRAND_FRAME,
  VALIDATOR_PRESETS,
} from '../models/canonicalSamples';
import { GoogleSignInButton } from './GoogleSignInButton';

const HUNA_FOLDER_ID = '1cg82goN6YPuDoad7_GnvVyox0WeZmBoa';

export function ContractValidatorView() {
  // 1. Brand Frame 7/7 Pre-Flight Gate State
  const [brandTenant, setBrandTenant] = useState<TenantKey>('huna');
  const [brandFrame, setBrandFrame] = useState<BrandFrame>(HUNA_BRAND_FRAME);
  const brandAudit = useMemo(() => validateBrandFrame(brandFrame), [brandFrame]);

  // 2. JSON Contract Validator & Legacy Normalizer State
  const [rawJson, setRawJson] = useState<string>(VALIDATOR_PRESETS[2].payload);
  const validation = useMemo(() => validateAndNormalizePayload(rawJson), [rawJson]);

  // 3. Deterministic Copy & WPM Auditor State
  const [sampleCopy, setSampleCopy] = useState<string>(
    'یک گفتگوی خاموش آغاز می‌شود. میان آب، حرکت دست، و ردی که باقی می‌ماند. هر داستان، اثری از خود می‌گذارد. هونا — روایت را به تن کن.'
  );
  const copyAudit = useMemo(
    () =>
      validateWordCountCompliance(
        sampleCopy,
        brandFrame.TARGET_FORMAT || 'Instagram Reels (حداکثر 75 کلمه)',
        Number(brandFrame.VIDEO_DURATION_SEC) || 30
      ),
    [sampleCopy, brandFrame.TARGET_FORMAT, brandFrame.VIDEO_DURATION_SEC]
  );

  // 4. Optional Google Drive Read-Only Loader (Preserving authorized drive.readonly scope)
  const [driveUser, setDriveUser] = useState<User | null>(null);
  const [needsDriveAuth, setNeedsDriveAuth] = useState(true);
  const [driveFolderId, setDriveFolderId] = useState<string>(HUNA_FOLDER_ID);
  const [driveFiles, setDriveFiles] = useState<DriveFileItem[]>([]);
  const [driveLoading, setDriveLoading] = useState(false);
  const [driveError, setDriveError] = useState<string | null>(null);

  const loadDriveList = useCallback(async (targetId: string, tokenOverride?: string) => {
    const token = tokenOverride ?? (await getAccessToken());
    if (!token) {
      setNeedsDriveAuth(true);
      return;
    }
    setDriveLoading(true);
    setDriveError(null);
    try {
      const items = await listFolderFiles(targetId, token);
      setDriveFiles(items);
    } catch (err) {
      if (err instanceof DriveAuthError) {
        clearCachedToken();
        setNeedsDriveAuth(true);
      }
      setDriveError(err instanceof Error ? err.message : 'خطا در خواندن پوشه Google Drive');
    } finally {
      setDriveLoading(false);
    }
  }, []);

  useEffect(() => {
    return initAuth(
      (authedUser, token) => {
        setDriveUser(authedUser);
        setNeedsDriveAuth(false);
        void loadDriveList(driveFolderId, token);
      },
      () => {
        setDriveUser(null);
        setNeedsDriveAuth(true);
        setDriveFiles([]);
      }
    );
  }, [driveFolderId, loadDriveList]);

  const handleDriveSignIn = async () => {
    setDriveError(null);
    try {
      const res = await googleSignIn();
      if (res) {
        setDriveUser(res.user);
        setNeedsDriveAuth(false);
        await loadDriveList(driveFolderId, res.accessToken);
      }
    } catch (err) {
      setDriveError(err instanceof Error ? err.message : 'ورود گوگل ناموفق بود.');
    }
  };

  const handleDriveSignOut = async () => {
    await logout();
    setDriveUser(null);
    setNeedsDriveAuth(true);
    setDriveFiles([]);
  };

  const handleLoadDriveJson = async (file: DriveFileItem) => {
    const token = await getAccessToken();
    if (!token) {
      setNeedsDriveAuth(true);
      return;
    }
    setDriveLoading(true);
    setDriveError(null);
    try {
      const content = await fetchFilePreviewText(file, token);
      setRawJson(content);
    } catch (err) {
      setDriveError(err instanceof Error ? err.message : 'خطا در دریافت محتوای فایل');
    } finally {
      setDriveLoading(false);
    }
  };

  const handleSwitchTenantPreset = (tenant: TenantKey) => {
    setBrandTenant(tenant);
    setBrandFrame(tenant === 'huna' ? HUNA_BRAND_FRAME : PARENT_BRAND_FRAME);
  };

  return (
    <div className="space-y-10">
      {/* Section 1: JSON Contract Validator & Legacy Normalizer */}
      <section aria-labelledby="validator-heading">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E4E1D9] pb-4">
          <div>
            <h1
              id="validator-heading"
              className="text-2xl font-semibold tracking-tight text-[#161614]"
              style={{ textWrap: 'balance' }}
            >
              اعتبارسنج زنده قراردادها و نرمالایزر صفر-توکن
            </h1>
            <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-[#5E5B53]">
              هر JSON ورودی (فایل‌های دست‌به‌دست، دسته‌های اجتماعی یا خروجی متخصصان) را بدون مصرف توکن بررسی و به قرارداد یکپارچه تبدیل می‌کند.
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {VALIDATOR_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => setRawJson(preset.payload)}
                className="cursor-pointer whitespace-nowrap rounded-md border border-[#E4E1D9] bg-white px-3 py-1.5 text-xs font-medium text-[#161614] transition-colors hover:bg-[#EFECE4]"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-3 rounded-lg border border-[#E4E1D9] bg-white p-4 lg:col-span-6">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-[#161614]">ورودی JSON خام</span>
              <span className="font-mono text-[#5E5B53]" dir="ltr">
                type: {validation.detected_type}
              </span>
            </div>
            <textarea
              rows={14}
              value={rawJson}
              onChange={(e) => setRawJson(e.target.value)}
              dir="ltr"
              className="w-full rounded-md border border-[#E4E1D9] bg-[#FAF9F6] p-3 font-mono text-xs leading-relaxed text-[#161614] focus:border-[#275770] focus:outline-none"
            />
          </div>

          <div className="flex flex-col space-y-4 rounded-lg border border-[#E4E1D9] bg-white p-4 lg:col-span-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFECE4] pb-3 text-xs">
              <span className="font-medium text-[#161614]">نتیجه ممیزی اسکیما</span>
              <span
                className={
                  validation.valid
                    ? 'font-semibold text-[#15803D]'
                    : 'font-semibold text-[#B91C1C]'
                }
              >
                {validation.valid ? 'تاییدشده مطابق قرارداد' : 'دارای خطای قرارداد'}
              </span>
            </div>

            {validation.issues.length > 0 ? (
              <div className="space-y-2">
                {validation.issues.map((issue, idx) => (
                  <div
                    key={idx}
                    className="rounded-md border border-[#E4E1D9] bg-[#FAF9F6] px-3 py-2 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-medium text-[#161614]" dir="ltr">
                        {issue.field}
                      </span>
                      <span
                        className={
                          issue.level === 'error'
                            ? 'font-medium text-[#B91C1C]'
                            : issue.level === 'warning'
                              ? 'font-medium text-[#B45309]'
                              : 'font-medium text-[#275770]'
                        }
                      >
                        {issue.level === 'error'
                          ? 'خطا'
                          : issue.level === 'warning'
                            ? 'هشدار'
                            : 'نرمال‌سازی خودکار'}
                      </span>
                    </div>
                    <p className="mt-1 leading-relaxed text-[#5E5B53]">{issue.message}</p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-md border border-[#E4E1D9] bg-[#FAF9F6] px-3 py-2.5 text-xs text-[#15803D]">
                بدون هیچ تداخل اسکیما یا فیلد گم‌شده (۱۰۰٪ مطابق مدل مرجع).
              </div>
            )}

            {validation.normalized_json && (
              <div className="flex-1">
                <div className="mb-1.5 text-xs font-medium text-[#5E5B53]">
                  خروجی استانداردسازی‌شده (Canonical JSON):
                </div>
                <pre
                  dir="ltr"
                  className="max-h-64 overflow-auto rounded-md border border-[#E4E1D9] bg-[#FAF9F6] p-3 font-mono text-xs leading-relaxed text-[#161614]"
                >
                  {JSON.stringify(validation.normalized_json, null, 2)}
                </pre>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Section 2: Brand Frame 7/7 Pre-Flight Gate & Word-Count Audit */}
      <section aria-labelledby="preflight-heading" className="grid grid-cols-1 gap-6 border-t border-[#E4E1D9] pt-8 lg:grid-cols-12">
        {/* Brand Frame 7/7 */}
        <div className="rounded-lg border border-[#E4E1D9] bg-white p-5 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFECE4] pb-3">
            <div>
              <h2 id="preflight-heading" className="text-lg font-semibold text-[#161614]">
                گیت پیش‌پرواز Brand Frame ({brandAudit.filled_count} / {brandAudit.total_required})
              </h2>
              <p className="mt-0.5 text-xs text-[#5E5B53]">
                تا زمان پر شدن هر ۷ فیلد، پایپ‌لاین اجازه فراخوانی مدل‌های هوش مصنوعی را نمی‌دهد.
              </p>
            </div>
            <div className="inline-flex rounded-md border border-[#E4E1D9] bg-[#EFECE4] p-0.5">
              <button
                type="button"
                onClick={() => handleSwitchTenantPreset('huna')}
                className={`cursor-pointer whitespace-nowrap rounded px-3 py-1 text-xs font-medium ${
                  brandTenant === 'huna'
                    ? 'bg-white text-[#161614] shadow-xs'
                    : 'text-[#5E5B53]'
                }`}
              >
                برند HUNA (7/7)
              </button>
              <button
                type="button"
                onClick={() => handleSwitchTenantPreset('parent')}
                className={`cursor-pointer whitespace-nowrap rounded px-3 py-1 text-xs font-medium ${
                  brandTenant === 'parent'
                    ? 'bg-white text-[#161614] shadow-xs'
                    : 'text-[#5E5B53]'
                }`}
              >
                پلتفرم مادر (0/7)
              </button>
            </div>
          </div>

          <div className="mt-4 space-y-3">
            {REQUIRED_BRAND_KEYS.map((key) => {
              const value = brandFrame[key];
              const isEmpty = String(value ?? '').trim() === '';
              return (
                <div key={key} className="grid grid-cols-1 gap-1.5 sm:grid-cols-12 sm:items-center">
                  <label className="font-mono text-[11px] font-medium text-[#161614] sm:col-span-4" dir="ltr">
                    {key}
                  </label>
                  <input
                    type={key === 'VIDEO_DURATION_SEC' ? 'number' : 'text'}
                    value={value}
                    onChange={(e) =>
                      setBrandFrame((prev) => ({
                        ...prev,
                        [key]:
                          key === 'VIDEO_DURATION_SEC'
                            ? e.target.value === ''
                              ? ''
                              : Number(e.target.value)
                            : e.target.value,
                      }))
                    }
                    placeholder={isEmpty ? 'خالی (گیت مسدود)' : ''}
                    className={`rounded-md border px-3 py-1.5 text-xs sm:col-span-8 focus:outline-none ${
                      isEmpty
                        ? 'border-[#B91C1C]/40 bg-[#B91C1C]/5 text-[#B91C1C]'
                        : 'border-[#E4E1D9] bg-[#FAF9F6] text-[#161614] focus:border-[#275770]'
                    }`}
                  />
                </div>
              );
            })}
          </div>
        </div>

        {/* Deterministic Copy & WPM Checker */}
        <div className="flex flex-col justify-between rounded-lg border border-[#E4E1D9] bg-white p-5 lg:col-span-5">
          <div className="space-y-3">
            <h2 className="text-lg font-semibold text-[#161614]">
              ممیزی تعداد کلمات و ریتم گفتار
            </h2>
            <p className="text-xs leading-relaxed text-[#5E5B53]">
              محاسبه قطعی مطابقت متن ریلز با <span className="font-mono" dir="ltr">TARGET_FORMAT</span> و سقف ۱۵۰ کلمه بر دقیقه (WPM) پیش از تایید نهایی Stage 2.
            </p>
            <textarea
              rows={6}
              value={sampleCopy}
              onChange={(e) => setSampleCopy(e.target.value)}
              className="w-full rounded-md border border-[#E4E1D9] bg-[#FAF9F6] p-3 text-xs leading-relaxed text-[#161614] focus:border-[#275770] focus:outline-none"
            />
          </div>

          <div className="mt-4 divide-y divide-[#EFECE4] rounded-md border border-[#E4E1D9] bg-[#FAF9F6] text-xs">
            <div className="flex items-center justify-between px-3.5 py-2.5">
              <span className="text-[#5E5B53]">تعداد کلمات فعلی</span>
              <span className="font-mono font-semibold text-[#161614] tabular-nums">
                {copyAudit.word_count}
              </span>
            </div>
            <div className="flex items-center justify-between px-3.5 py-2.5">
              <span className="text-[#5E5B53]">بازه مجاز استخراج‌شده</span>
              <span className="font-mono font-semibold text-[#161614] tabular-nums" dir="ltr">
                {copyAudit.allowed_range} words
              </span>
            </div>
            <div className="flex items-center justify-between px-3.5 py-2.5">
              <span className="text-[#5E5B53]">سقف گفتار ۳۰ ثانیه (150 WPM)</span>
              <span className="font-mono font-semibold text-[#161614] tabular-nums">
                {copyAudit.max_spoken_words_at_150wpm} کلمه
              </span>
            </div>
            <div className="flex items-center justify-between px-3.5 py-2.5">
              <span className="text-[#5E5B53]">وضعیت ممیزی</span>
              <span
                className={
                  copyAudit.compliant
                    ? 'font-semibold text-[#15803D]'
                    : 'font-semibold text-[#B45309]'
                }
              >
                {copyAudit.compliant ? 'تاییدشده (PASS)' : 'نیازمند بازنگری (FLAGGED)'}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Section 3: Google Drive Read-Only Contract Loader */}
      <section aria-labelledby="drive-loader-heading" className="border-t border-[#E4E1D9] pt-8">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-[#E4E1D9] bg-white p-5">
          <div>
            <h2 id="drive-loader-heading" className="text-base font-semibold text-[#161614]">
              بارگذاری مستقیم فایل‌های JSON از Google Drive (فقط خواندنی)
            </h2>
            <p className="mt-1 text-xs text-[#5E5B53]">
              با دسترسی تاییدشده <span className="font-mono" dir="ltr">drive.readonly</span> می‌توانید پوشه‌های <span className="font-mono" dir="ltr">Team Assistance</span> یا <span className="font-mono" dir="ltr">HUNA AI Assistants</span> را باز کرده و فایل‌های <span className="font-mono" dir="ltr">.json</span> را مستقیماً وارد اعتبارسنج بالا کنید.
            </p>
          </div>

          {needsDriveAuth ? (
            <GoogleSignInButton
              onClick={handleDriveSignIn}
              label="اتصال به Google Drive"
            />
          ) : (
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="text-[#5E5B53]">{driveUser?.email}</span>
              <button
                type="button"
                onClick={() => setDriveFolderId(HUNA_FOLDER_ID)}
                className={`cursor-pointer rounded border px-2.5 py-1 ${
                  driveFolderId === HUNA_FOLDER_ID
                    ? 'border-[#275770] bg-[#275770] text-white'
                    : 'border-[#E4E1D9] bg-[#FAF9F6] text-[#161614]'
                }`}
              >
                پوشه HUNA
              </button>
              <button
                type="button"
                onClick={() => setDriveFolderId(DEFAULT_FOLDER_ID)}
                className={`cursor-pointer rounded border px-2.5 py-1 ${
                  driveFolderId === DEFAULT_FOLDER_ID
                    ? 'border-[#275770] bg-[#275770] text-white'
                    : 'border-[#E4E1D9] bg-[#FAF9F6] text-[#161614]'
                }`}
              >
                پوشه مادر Team Assistance
              </button>
              <button
                type="button"
                onClick={handleDriveSignOut}
                className="cursor-pointer rounded border border-[#E4E1D9] bg-[#FAF9F6] px-2.5 py-1 text-[#5E5B53] hover:text-[#161614]"
              >
                خروج
              </button>
            </div>
          )}

          {driveError && (
            <div className="w-full rounded-md border border-[#B91C1C]/30 bg-[#B91C1C]/5 px-3 py-2 text-xs text-[#B91C1C]">
              {driveError}
            </div>
          )}

          {!needsDriveAuth && (
            <div className="w-full border-t border-[#EFECE4] pt-4">
              {driveLoading ? (
                <div className="text-xs text-[#5E5B53]">در حال بارگذاری فایل‌های درایو...</div>
              ) : driveFiles.length === 0 ? (
                <div className="text-xs text-[#5E5B53]">فایلی در این پوشه یافت نشد.</div>
              ) : (
                <div className="divide-y divide-[#EFECE4] rounded-md border border-[#E4E1D9]">
                  {driveFiles.map((file) => {
                    const isFolder = file.mimeType === FOLDER_MIME_TYPE;
                    const isJson = file.name.toLowerCase().endsWith('.json');
                    return (
                      <div
                        key={file.id}
                        className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2 text-xs hover:bg-[#FAF9F6]"
                      >
                        <span className="font-mono text-[#161614]" dir="ltr">
                          {isFolder ? `[DIR] ${file.name}` : file.name}
                        </span>
                        <div className="flex items-center gap-2">
                          {isFolder && (
                            <button
                              type="button"
                              onClick={() => setDriveFolderId(file.id)}
                              className="cursor-pointer font-medium text-[#275770] hover:underline"
                            >
                              باز کردن زیرپوشه
                            </button>
                          )}
                          {isJson && (
                            <button
                              type="button"
                              onClick={() => void handleLoadDriveJson(file)}
                              className="cursor-pointer rounded border border-[#E4E1D9] bg-[#FAF9F6] px-2.5 py-1 font-medium text-[#161614] hover:bg-[#EFECE4]"
                            >
                              ارسال به اعتبارسنج
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
