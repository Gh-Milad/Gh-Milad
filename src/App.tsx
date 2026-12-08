import { useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { AiModelsWorkbench } from './components/AiModelsWorkbench';
import { CanonicalExportView } from './components/CanonicalExportView';
import { ContractValidatorView } from './components/ContractValidatorView';
import { SchemaRegistryView } from './components/SchemaRegistryView';
import {
  auth,
  CEO_EMAIL,
  OPERATOR_EMAIL,
  resolveTeamRole,
  signInTeamGoogle,
  signOutTeam,
  type TeamRole,
} from './lib/firebase';

type ActiveSection = 'ai-models' | 'schemas' | 'validator' | 'export';

const NAV_ITEMS: Array<{ id: ActiveSection; label: string }> = [
  { id: 'ai-models', label: 'مدل‌های هوش مصنوعی' },
  { id: 'schemas', label: 'قراردادهای داده' },
  { id: 'validator', label: 'اعتبارسنج زنده' },
  { id: 'export', label: 'خروجی پایتون' },
];

export default function App() {
  const [activeSection, setActiveSection] = useState<ActiveSection>('ai-models');
  const [authReady, setAuthReady] = useState(false);
  const [teamUser, setTeamUser] = useState<User | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setTeamUser(user);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const teamRole: TeamRole = resolveTeamRole(teamUser);

  const handleTeamSignIn = async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signInTeamGoogle();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'خطا در ورود با حساب گوگل');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleTeamSignOut = async () => {
    setAuthBusy(true);
    try {
      await signOutTeam();
    } finally {
      setAuthBusy(false);
    }
  };

  const handleJumpToRunner = () => {
    setActiveSection('ai-models');
    window.setTimeout(() => {
      document.getElementById('live-runner')?.scrollIntoView({ behavior: 'smooth' });
    }, 60);
  };

  return (
    <div className="min-h-screen bg-[#F6F5F1] text-[#161614]">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="border-b border-[#E4E1D9] bg-white">
        <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-8 px-6 py-4">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveSection('ai-models')}
            className="cursor-pointer whitespace-nowrap shrink-0 text-base font-bold tracking-tight text-[#161614]"
          >
            TEAM ASSISTANTS
          </button>

          {/* Zone 2: Concise single-line navigation links */}
          <nav
            aria-label="بخش‌های اصلی هسته مدل‌ها"
            className="hidden items-center gap-6 md:flex"
          >
            {NAV_ITEMS.map((item) => {
              const active = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveSection(item.id)}
                  className={`cursor-pointer whitespace-nowrap shrink-0 border-b-2 py-1 text-sm font-medium transition-colors ${
                    active
                      ? 'border-[#275770] text-[#161614]'
                      : 'border-transparent text-[#5E5B53] hover:text-[#161614]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single Primary Action */}
          <button
            type="button"
            onClick={handleJumpToRunner}
            className="cursor-pointer whitespace-nowrap shrink-0 rounded-md bg-[#275770] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#1D4357]"
          >
            پذیرش مشتری جدید
          </button>
        </div>

        {/* Mobile Secondary Navigation Row */}
        <div className="flex items-center gap-2 overflow-x-auto border-t border-[#EFECE4] px-4 py-2 md:hidden">
          {NAV_ITEMS.map((item) => {
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveSection(item.id)}
                className={`cursor-pointer whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium ${
                  active
                    ? 'bg-[#275770] text-white'
                    : 'bg-[#FAF9F6] text-[#5E5B53]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* Team Access & Role Bar */}
      <div className="border-b border-[#E4E1D9] bg-[#FAF9F6]">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-3 px-6 py-2.5 text-xs">
          {!authReady ? (
            <span className="text-[#5E5B53]">در حال بررسی وضعیت ورود تیمی...</span>
          ) : !teamUser ? (
            <div className="flex flex-wrap items-center gap-2 text-[#5E5B53]">
              <span>همگام‌سازی ابری تیم غیرفعال است.</span>
              <span>برای دسترسی مشترک وارد شوید:</span>
              <span className="font-mono text-[11px] text-[#161614]" dir="ltr">
                CEO: {CEO_EMAIL} · Operator: {OPERATOR_EMAIL}
              </span>
            </div>
          ) : teamRole === 'unauthorized' ? (
            <div className="text-[#B91C1C]">
              حساب <span className="font-mono" dir="ltr">{teamUser.email}</span> در لیست مجاز تیم ثبت نشده است.
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-semibold text-[#161614]">
                {teamRole === 'ceo'
                  ? 'نقش فعال: مدیرعامل (بررسی و تایید نهایی)'
                  : 'نقش فعال: همکار اجرایی (انجام مراحل و ارسال برای تایید)'}
              </span>
              <span className="font-mono text-[11px] text-[#275770]" dir="ltr">
                {teamUser.email}
              </span>
            </div>
          )}

          <div className="flex items-center gap-3">
            {authError && <span className="text-[#B91C1C]">{authError}</span>}
            {!teamUser ? (
              <button
                type="button"
                disabled={authBusy}
                onClick={() => void handleTeamSignIn()}
                className="cursor-pointer whitespace-nowrap rounded-md border border-[#275770] bg-white px-3 py-1 text-xs font-medium text-[#275770] hover:bg-[#275770]/5 disabled:opacity-50"
              >
                {authBusy ? 'در حال اتصال...' : 'ورود با حساب گوگل تیم'}
              </button>
            ) : (
              <button
                type="button"
                disabled={authBusy}
                onClick={() => void handleTeamSignOut()}
                className="cursor-pointer whitespace-nowrap rounded-md border border-[#E4E1D9] bg-white px-3 py-1 text-xs font-medium text-[#5E5B53] hover:text-[#161614] disabled:opacity-50"
              >
                خروج از حساب
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Content Workspace */}
      <main className="mx-auto max-w-[1280px] px-6 py-8">
        {activeSection === 'ai-models' && (
          <AiModelsWorkbench authReady={authReady} teamUser={teamUser} teamRole={teamRole} />
        )}
        {activeSection === 'schemas' && <SchemaRegistryView />}
        {activeSection === 'validator' && <ContractValidatorView />}
        {activeSection === 'export' && <CanonicalExportView />}
      </main>

      {/* Clean Quiet Footer */}
      <footer className="border-t border-[#E4E1D9] bg-white">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-4 px-6 py-4 text-xs text-[#5E5B53]">
          <span>هسته مدل‌ها و قراردادهای TEAM ASSISTANTS · جداسازی برند HUNA (REP-03)</span>
          <span>گیت تایید مدیرعامل GOV-01 فعال است</span>
        </div>
      </footer>
    </div>
  );
}
