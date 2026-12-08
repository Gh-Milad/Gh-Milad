import { type ChangeEvent, useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import type { TeamRole } from '../lib/firebase';
import {
  deleteWorkspaceByCeo,
  saveWorkspaceRecord,
  submitCeoReview,
  subscribeTeamWorkspaces,
  type CeoReviewStatus,
  type SharedWorkspaceRecord,
} from '../lib/workspaceStore';
import {
  REQUIRED_BRAND_KEYS,
  validateBrandFrame,
  type BrandFrame,
  type ClientIntakeSynthesis,
  type ContentPackage,
  type MarketIntelligenceBrief,
  type ScenarioScript,
  type UploadedClientFile,
} from '../models/canonicalSchemas';
import { AI_MODEL_MATRIX, type ModelTier } from '../models/modelRegistry';

interface AiModelsWorkbenchProps {
  authReady?: boolean;
  teamUser?: User | null;
  teamRole?: TeamRole;
}

type WorkbenchTab = 'intake-pipeline' | 'model-matrix';
type StageOption = 'stage1_market' | 'stage2_content' | 'stage3_scenario';
type ThinkingOption = 'LOW' | 'MEDIUM' | 'HIGH';

interface StageRunOutput {
  stage: StageOption;
  model: string;
  elapsed_ms: number;
  usage: {
    promptTokenCount?: number;
    thoughtsTokenCount?: number;
    candidatesTokenCount?: number;
    totalTokenCount?: number;
  } | null;
  deterministic_audit: Record<string, unknown> | null;
  handoff_packet: {
    handoff_id: string;
    stage: string;
    status: string;
    structured_data: MarketIntelligenceBrief | ContentPackage | ScenarioScript;
  };
}

const TIER_LABELS: Record<ModelTier, string> = {
  free_standard: 'کلید استاندارد AI Studio',
  paid_upgrade: 'نیازمند Paid Key',
  deterministic_zero_token: 'صفر توکن (قطعی)',
  legacy_colab: 'مرجع قدیمی Colab',
};

function readFileAsClientInput(file: File): Promise<UploadedClientFile> {
  return new Promise((resolve, reject) => {
    const isTextLike =
      file.type.startsWith('text/') ||
      /\.(txt|md|csv|json|tsv|yaml|yml)$/i.test(file.name);

    const reader = new FileReader();
    reader.onerror = () => reject(new Error(`خطا در خواندن فایل ${file.name}`));

    if (isTextLike) {
      reader.onload = () => {
        resolve({
          name: file.name,
          mimeType: file.type || 'text/plain',
          size: file.size,
          encoding: 'text',
          content: String(reader.result || ''),
        });
      };
      reader.readAsText(file, 'utf-8');
    } else {
      reader.onload = () => {
        const dataUrl = String(reader.result || '');
        const commaIdx = dataUrl.indexOf(',');
        const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
        resolve({
          name: file.name,
          mimeType: file.type || 'application/octet-stream',
          size: file.size,
          encoding: 'base64',
          content: base64,
        });
      };
      reader.readAsDataURL(file);
    }
  });
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const REVIEW_STATUS_LABELS: Record<CeoReviewStatus, string> = {
  draft: 'پیش‌نویس همکار',
  pending_review: 'در انتظار بررسی مدیرعامل',
  needs_revision: 'نیازمند اصلاح',
  approved: 'تایید نهایی مدیرعامل',
};

export function AiModelsWorkbench({
  authReady = false,
  teamUser = null,
  teamRole = 'guest',
}: AiModelsWorkbenchProps) {
  const [subTab, setSubTab] = useState<WorkbenchTab>('intake-pipeline');
  const [tierFilter, setTierFilter] = useState<'all' | ModelTier>('all');

  // Cloud Team Workspaces (Firestore Sync between CEO & Operator)
  const [sharedWorkspaces, setSharedWorkspaces] = useState<SharedWorkspaceRecord[]>([]);
  const [activeWorkspace, setActiveWorkspace] = useState<SharedWorkspaceRecord | null>(null);
  const [loadedFileNames, setLoadedFileNames] = useState<string[]>([]);
  const [syncBusy, setSyncBusy] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const [ceoReviewNotesDraft, setCeoReviewNotesDraft] = useState('');

  // Step 1: Client Intake Inputs (Zero Raw JSON!)
  const [uploadedFiles, setUploadedFiles] = useState<UploadedClientFile[]>([]);
  const [clientBrandName, setClientBrandName] = useState('');
  const [clientInstagram, setClientInstagram] = useState('');
  const [clientYoutube, setClientYoutube] = useState('');
  const [clientGoals, setClientGoals] = useState('');
  const [competitorsText, setCompetitorsText] = useState('');
  const [autoDiscoverCompetitors, setAutoDiscoverCompetitors] = useState(true);
  const [isLoadingSample, setIsLoadingSample] = useState(false);
  const [isProcessingIntake, setIsProcessingIntake] = useState(false);
  const [intakeError, setIntakeError] = useState<string | null>(null);

  // Step 2: Auto-Populated System Records
  const [synthesis, setSynthesis] = useState<ClientIntakeSynthesis | null>(null);
  const [brandFrame, setBrandFrame] = useState<BrandFrame | null>(null);
  const [intakeApproved, setIntakeApproved] = useState(false);

  // Step 3: Specialist Pipeline Execution
  const [thinkingLevel, setThinkingLevel] = useState<ThinkingOption>('LOW');
  const [activeStage, setActiveStage] = useState<StageOption>('stage1_market');
  const [runningStage, setRunningStage] = useState<StageOption | null>(null);
  const [stageError, setStageError] = useState<string | null>(null);
  const [stageOutputs, setStageOutputs] = useState<Partial<Record<StageOption, StageRunOutput>>>({});
  const [approvedStages, setApprovedStages] = useState<Partial<Record<StageOption, boolean>>>({});

  const brandAudit = brandFrame ? validateBrandFrame(brandFrame) : null;
  const isLockedByCeo =
    activeWorkspace?.ceoReviewStatus === 'approved' && teamRole !== 'ceo';

  useEffect(() => {
    if (!authReady || !teamUser || (teamRole !== 'ceo' && teamRole !== 'operator')) {
      setSharedWorkspaces([]);
      return;
    }
    const unsub = subscribeTeamWorkspaces(
      teamUser.email || '',
      teamRole,
      (items) => {
        setSharedWorkspaces(items);
        setActiveWorkspace((prev) => {
          if (!prev) return null;
          return items.find((item) => item.workspaceId === prev.workspaceId) ?? prev;
        });
      },
      (err) => {
        setSyncError(err.message);
      }
    );
    return unsub;
  }, [authReady, teamUser, teamRole]);

  const filteredModels =
    tierFilter === 'all'
      ? AI_MODEL_MATRIX
      : AI_MODEL_MATRIX.filter((m) => m.tier === tierFilter);

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    setIntakeError(null);
    try {
      const parsed = await Promise.all(Array.from(fileList).map(readFileAsClientInput));
      setUploadedFiles((prev) => [...prev, ...parsed].slice(0, 8));
    } catch (err) {
      setIntakeError(err instanceof Error ? err.message : 'خطا در آپلود فایل');
    } finally {
      e.target.value = '';
    }
  };

  const handleLoadHunaSampleFiles = async () => {
    setIsLoadingSample(true);
    setIntakeError(null);
    try {
      const res = await fetch('/api/samples/huna-files');
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setIntakeError(data.error || 'خطا در بارگذاری فایل‌های نمونه');
        return;
      }
      setUploadedFiles(data.files || []);
      setClientBrandName(data.suggested_brand_name || 'HUNA');
      setClientInstagram(data.suggested_instagram || '@huna.concept');
      setClientYoutube(data.suggested_youtube || '');
      setClientGoals(data.suggested_goals || '');
      setCompetitorsText('');
      setAutoDiscoverCompetitors(true);
    } catch (err) {
      setIntakeError(err instanceof Error ? err.message : 'خطا در ارتباط با سرور');
    } finally {
      setIsLoadingSample(false);
    }
  };

  const handleProcessIntake = async () => {
    setIsProcessingIntake(true);
    setIntakeError(null);
    setStageError(null);
    try {
      const res = await fetch('/api/intake/process', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client_brand_name: clientBrandName,
          client_goals: clientGoals,
          client_instagram: clientInstagram,
          client_youtube: clientYoutube,
          competitors_text: competitorsText,
          auto_discover_competitors: autoDiscoverCompetitors || !competitorsText.trim(),
          files: uploadedFiles,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setIntakeError(data.error || `خطا در پردازش پرونده مشتری (${res.status})`);
        return;
      }

      const syn = data.synthesis as ClientIntakeSynthesis;
      setSynthesis(syn);
      setBrandFrame(syn.populated_brand_frame);
      setIntakeApproved(false);
      setStageOutputs({});
      setApprovedStages({});
      setActiveStage('stage1_market');
    } catch (err) {
      setIntakeError(err instanceof Error ? err.message : 'خطا در برقراری ارتباط با سرور');
    } finally {
      setIsProcessingIntake(false);
    }
  };

  const handleRunSpecialist = async (targetStage: StageOption) => {
    if (!synthesis || !brandFrame) return;

    let stageContext: unknown = null;
    if (targetStage === 'stage1_market') {
      stageContext = {
        client_brand_name: synthesis.client_brand_name,
        files_summary: synthesis.files_summary,
        client_goals: synthesis.client_goals_aligned,
        competitors: synthesis.competitors,
        social_audits: synthesis.social_audits,
        youtube_live_feeds: synthesis.youtube_live_feeds,
        initial_data_packet: synthesis.initial_data_packet,
      };
    } else if (targetStage === 'stage2_content') {
      stageContext = stageOutputs.stage1_market?.handoff_packet.structured_data;
    } else {
      stageContext = stageOutputs.stage2_content?.handoff_packet.structured_data;
    }

    if (!stageContext) {
      setStageError('ابتدا مرحله قبلی را اجرا و تایید کنید.');
      return;
    }

    setRunningStage(targetStage);
    setStageError(null);
    try {
      const res = await fetch('/api/models/run-stage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          stage: targetStage,
          thinking_level: thinkingLevel,
          campaign_goal: synthesis.client_goals_aligned || clientGoals,
          brand_frame: brandFrame,
          stage_context: stageContext,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setStageError(data.error || `خطا در اجرای مرحله (${res.status})`);
        return;
      }
      setStageOutputs((prev) => ({
        ...prev,
        [targetStage]: { ...data, stage: targetStage } as StageRunOutput,
      }));
      setActiveStage(targetStage);
    } catch (err) {
      setStageError(err instanceof Error ? err.message : 'خطا در اجرای متخصص');
    } finally {
      setRunningStage(null);
    }
  };

  const handleLoadSharedWorkspace = (ws: SharedWorkspaceRecord) => {
    setActiveWorkspace(ws);
    setClientBrandName(ws.clientBrandName || '');
    setClientInstagram(ws.clientInstagram || '');
    setClientYoutube(ws.clientYoutube || '');
    setClientGoals(ws.clientGoals || '');
    setLoadedFileNames(ws.uploadedFileNames || []);
    setUploadedFiles([]);
    setSynthesis(ws.synthesis);
    setBrandFrame(ws.brandFrame);
    setIntakeApproved(Boolean(ws.synthesis));
    setStageOutputs({
      stage1_market: ws.stage1Output as unknown as StageRunOutput | undefined,
      stage2_content: ws.stage2Output as unknown as StageRunOutput | undefined,
      stage3_scenario: ws.stage3Output as unknown as StageRunOutput | undefined,
    });
    setApprovedStages(ws.operatorApprovedStages || {});
    setCeoReviewNotesDraft(ws.ceoNotes || '');
    setSyncError(null);
    setSyncNotice(`پرونده ${ws.clientBrandName} در میز کار بارگذاری شد.`);
  };

  const handleResetNewWorkspace = () => {
    setActiveWorkspace(null);
    setUploadedFiles([]);
    setLoadedFileNames([]);
    setClientBrandName('');
    setClientInstagram('');
    setClientYoutube('');
    setClientGoals('');
    setCompetitorsText('');
    setSynthesis(null);
    setBrandFrame(null);
    setIntakeApproved(false);
    setStageOutputs({});
    setApprovedStages({});
    setCeoReviewNotesDraft('');
    setSyncNotice(null);
    setSyncError(null);
  };

  const handleSaveCloudWorkspace = async (nextStatus: 'draft' | 'pending_review') => {
    if (!teamUser || !brandFrame) return;
    setSyncBusy(true);
    setSyncError(null);
    setSyncNotice(null);
    try {
      const fileNames =
        uploadedFiles.length > 0
          ? uploadedFiles.map((f) => f.name)
          : loadedFileNames;
      const saved = await saveWorkspaceRecord({
        existingWorkspace: activeWorkspace,
        user: teamUser,
        clientBrandName:
          clientBrandName || synthesis?.client_brand_name || brandFrame.COMPANY_NICHE || 'New Client',
        clientInstagram,
        clientYoutube,
        clientGoals,
        uploadedFileNames: fileNames,
        brandFrame,
        synthesis,
        stage1Output: (stageOutputs.stage1_market as unknown as Record<string, unknown>) ?? null,
        stage2Output: (stageOutputs.stage2_content as unknown as Record<string, unknown>) ?? null,
        stage3Output: (stageOutputs.stage3_scenario as unknown as Record<string, unknown>) ?? null,
        operatorApprovedStages: approvedStages,
        nextStatus,
      });
      setActiveWorkspace(saved);
      setSyncNotice(
        nextStatus === 'pending_review'
          ? 'پرونده با موفقیت برای بررسی و تایید مدیرعامل ارسال شد.'
          : 'پیش‌نویس در فضای مشترک تیم ذخیره شد.'
      );
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'خطا در ذخیره‌سازی ابری');
    } finally {
      setSyncBusy(false);
    }
  };

  const handleCeoDecision = async (decision: 'approved' | 'needs_revision') => {
    if (!teamUser || teamRole !== 'ceo' || !activeWorkspace) return;
    setSyncBusy(true);
    setSyncError(null);
    setSyncNotice(null);
    try {
      await submitCeoReview(
        activeWorkspace.workspaceId,
        teamUser,
        decision,
        ceoReviewNotesDraft
      );
      setSyncNotice(
        decision === 'approved'
          ? 'پرونده توسط مدیرعامل تایید نهایی (GOV-01) شد.'
          : 'پرونده با یادداشت اصلاحی برای همکار اجرایی بازگردانده شد.'
      );
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'خطا در ثبت تصمیم مدیرعامل');
    } finally {
      setSyncBusy(false);
    }
  };

  const handleDeleteWorkspace = async (workspaceId: string) => {
    if (teamRole !== 'ceo') return;
    setSyncBusy(true);
    setSyncError(null);
    try {
      await deleteWorkspaceByCeo(workspaceId);
      if (activeWorkspace?.workspaceId === workspaceId) {
        handleResetNewWorkspace();
      }
      setSyncNotice('پرونده از فضای مشترک حذف شد.');
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'خطا در حذف پرونده');
    } finally {
      setSyncBusy(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Page Header & Workspace Mode Switcher */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E4E1D9] pb-4">
        <div>
          <h1
            className="text-2xl font-semibold tracking-tight text-[#161614]"
            style={{ textWrap: 'balance' }}
          >
            {subTab === 'intake-pipeline'
              ? 'پذیرش فایل‌های مشتری، کشف رقبا و ممیزی اینستاگرام و یوتیوب'
              : 'ماتریس مدل‌های هوش مصنوعی و تخصیص نقش‌ها'}
          </h1>
          <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-[#5E5B53]">
            {subTab === 'intake-pipeline'
              ? 'مشتری فایل‌ها و خواسته‌هایش را بارگذاری می‌کند؛ سیستم اسناد داخلی را پر می‌کند، رقبا را می‌یابد یا بررسی می‌کند، صفحات اینستاگرام و یوتیوب مشتری و رقبا را تحلیل می‌کند و مسیر ۳ متخصص را آماده می‌سازد.'
              : 'نقشه کامل تخصیص مدل‌های Gemini و لایه صفر-توکن در معماری TEAM ASSISTANTS.'}
          </p>
        </div>

        <div
          role="tablist"
          aria-label="نمای کاری مدل‌ها"
          className="inline-flex rounded-lg border border-[#E4E1D9] bg-[#EFECE4] p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'intake-pipeline'}
            onClick={() => setSubTab('intake-pipeline')}
            className={`cursor-pointer whitespace-nowrap shrink-0 rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors ${
              subTab === 'intake-pipeline'
                ? 'bg-white text-[#161614] shadow-xs'
                : 'text-[#5E5B53] hover:text-[#161614]'
            }`}
          >
            جریان پذیرش مشتری و ممیزی شبکه‌ها
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'model-matrix'}
            onClick={() => setSubTab('model-matrix')}
            className={`cursor-pointer whitespace-nowrap shrink-0 rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors ${
              subTab === 'model-matrix'
                ? 'bg-white text-[#161614] shadow-xs'
                : 'text-[#5E5B53] hover:text-[#161614]'
            }`}
          >
            ماتریس مدل‌های هوش مصنوعی
          </button>
        </div>
      </div>

      {subTab === 'intake-pipeline' ? (
        <div id="live-runner" className="space-y-10">
          {/* Shared Team Workspace Sync Panel (CEO <-> Operator) */}
          {(teamRole === 'ceo' || teamRole === 'operator') && (
            <section
              aria-labelledby="shared-workspaces-heading"
              className="rounded-lg border border-[#E4E1D9] bg-white p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFECE4] pb-3">
                <div>
                  <h2 id="shared-workspaces-heading" className="text-base font-semibold text-[#161614]">
                    میز کار مشترک تیم (همگام‌سازی زنده مدیرعامل و همکار اجرایی)
                  </h2>
                  <p className="mt-0.5 text-xs text-[#5E5B53]">
                    {teamRole === 'ceo'
                      ? 'پرونده‌های ارسالی همکار را برای بررسی و تایید نهایی باز کنید.'
                      : 'پرونده مشتری را کامل کنید، ذخیره بزنید و برای تایید مدیرعامل بفرستید.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleResetNewWorkspace}
                  className="cursor-pointer whitespace-nowrap rounded-md border border-[#E4E1D9] bg-[#FAF9F6] px-3 py-1.5 text-xs font-medium text-[#161614] hover:border-[#275770]"
                >
                  پرونده جدید
                </button>
              </div>

              {syncError && (
                <div className="mt-3 rounded-md border border-[#B91C1C]/30 bg-[#B91C1C]/5 px-3 py-2 text-xs text-[#B91C1C]">
                  {syncError}
                </div>
              )}
              {syncNotice && (
                <div className="mt-3 rounded-md border border-[#15803D]/30 bg-[#15803D]/5 px-3 py-2 text-xs text-[#15803D]">
                  {syncNotice}
                </div>
              )}

              {activeWorkspace?.ceoReviewStatus === 'needs_revision' && activeWorkspace.ceoNotes && (
                <div className="mt-3 rounded-md border border-[#B45309]/40 bg-[#B45309]/5 px-3.5 py-2.5 text-xs text-[#B45309]">
                  <span className="font-semibold">یادداشت اصلاحی مدیرعامل: </span>
                  <span>{activeWorkspace.ceoNotes}</span>
                </div>
              )}

              {isLockedByCeo && (
                <div className="mt-3 rounded-md border border-[#15803D]/30 bg-[#15803D]/5 px-3.5 py-2.5 text-xs text-[#15803D]">
                  این پرونده توسط مدیرعامل تایید نهایی شده و در حالت فقط‌خواندنی است.
                </div>
              )}

              {sharedWorkspaces.length === 0 ? (
                <p className="mt-3 text-xs text-[#5E5B53]">
                  هنوز پرونده مشترکی ذخیره نشده است. پس از پردازش اولین مشتری می‌توانید آن را اینجا ذخیره و ارسال کنید.
                </p>
              ) : (
                <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
                  {sharedWorkspaces.map((ws) => {
                    const isSelected = activeWorkspace?.workspaceId === ws.workspaceId;
                    return (
                      <div
                        key={ws.workspaceId}
                        className={`rounded-md border p-3.5 text-xs ${
                          isSelected
                            ? 'border-[#275770] bg-[#FAF9F6]'
                            : 'border-[#E4E1D9] bg-white'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-semibold text-[#161614]">{ws.clientBrandName}</span>
                          <span
                            className={`whitespace-nowrap font-semibold ${
                              ws.ceoReviewStatus === 'approved'
                                ? 'text-[#15803D]'
                                : ws.ceoReviewStatus === 'needs_revision'
                                  ? 'text-[#B91C1C]'
                                  : ws.ceoReviewStatus === 'pending_review'
                                    ? 'text-[#275770]'
                                    : 'text-[#B45309]'
                            }`}
                          >
                            {REVIEW_STATUS_LABELS[ws.ceoReviewStatus]}
                          </span>
                        </div>
                        <div className="mt-1 font-mono text-[11px] text-[#5E5B53]" dir="ltr">
                          {ws.updatedByEmail}
                        </div>
                        <div className="mt-3 flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => handleLoadSharedWorkspace(ws)}
                            className="cursor-pointer rounded bg-[#275770] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#1D4357]"
                          >
                            باز کردن
                          </button>
                          {teamRole === 'ceo' && (
                            <button
                              type="button"
                              disabled={syncBusy}
                              onClick={() => void handleDeleteWorkspace(ws.workspaceId)}
                              className="cursor-pointer rounded border border-[#E4E1D9] px-2.5 py-1 text-[11px] text-[#B91C1C] hover:border-[#B91C1C]/50 disabled:opacity-50"
                            >
                              حذف
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* CEO GOV-01 Review Action Box */}
              {teamRole === 'ceo' && activeWorkspace && (
                <div className="mt-4 border-t border-[#EFECE4] pt-4">
                  <div className="text-xs font-semibold text-[#161614]">
                    میز بررسی و تایید مدیرعامل (GOV-01) برای {activeWorkspace.clientBrandName}
                  </div>
                  <div className="mt-2 flex flex-col gap-3 md:flex-row md:items-end">
                    <div className="flex-1">
                      <label className="block text-[11px] text-[#5E5B53]">
                        یادداشت مدیرعامل برای همکار اجرایی (اختیاری)
                      </label>
                      <input
                        type="text"
                        value={ceoReviewNotesDraft}
                        onChange={(e) => setCeoReviewNotesDraft(e.target.value)}
                        placeholder="مثلاً: زاویه برند عالی است، فقط سناریوی ویدیو کوتاه‌تر شود..."
                        className="mt-1 w-full rounded-md border border-[#E4E1D9] bg-[#FAF9F6] px-3 py-1.5 text-xs text-[#161614]"
                      />
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={syncBusy}
                        onClick={() => void handleCeoDecision('approved')}
                        className="cursor-pointer whitespace-nowrap rounded-md bg-[#15803D] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#166534] disabled:opacity-50"
                      >
                        تایید نهایی پرونده
                      </button>
                      <button
                        type="button"
                        disabled={syncBusy}
                        onClick={() => void handleCeoDecision('needs_revision')}
                        className="cursor-pointer whitespace-nowrap rounded-md border border-[#B45309] bg-white px-3.5 py-2 text-xs font-medium text-[#B45309] hover:bg-[#B45309]/5 disabled:opacity-50"
                      >
                        بازگشت برای اصلاح
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </section>
          )}

          {/* STEP 1: Client File Upload + Requests + Competitors + Instagram/YouTube Handles */}
          <section aria-labelledby="intake-form-heading" className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="space-y-5 rounded-lg border border-[#E4E1D9] bg-white p-6 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFECE4] pb-3">
                <h2 id="intake-form-heading" className="text-lg font-semibold text-[#161614]">
                  ۰۱. دریافت فایل‌ها، خواسته‌ها و صفحات مشتری
                </h2>
                <button
                  type="button"
                  onClick={handleLoadHunaSampleFiles}
                  disabled={isLoadingSample}
                  className="cursor-pointer whitespace-nowrap text-xs font-medium text-[#275770] hover:underline disabled:opacity-50"
                >
                  {isLoadingSample ? 'در حال بارگذاری...' : 'بارگذاری فایل‌های واقعی HUNA از آرشیو'}
                </button>
              </div>

              {/* File Upload Zone */}
              <div>
                <label className="block text-xs font-medium text-[#161614]">
                  آپلود فایل‌های مشتری (PDF، تصاویر، CSV/JSON خروجی اینستاگرام، بریف یا متن)
                </label>
                <label className="mt-2 flex cursor-pointer flex-col items-center justify-center rounded-md border border-dashed border-[#C9C4B8] bg-[#FAF9F6] px-4 py-6 text-center transition-colors hover:border-[#275770] hover:bg-[#F3F1EB]">
                  <span className="text-xs font-medium text-[#161614]">
                    برای انتخاب فایل کلیک کنید (حداکثر ۸ فایل)
                  </span>
                  <span className="mt-1 text-[11px] text-[#5E5B53]">
                    PDF, PNG, JPG, WebP, CSV, JSON, TXT, Markdown
                  </span>
                  <input
                    type="file"
                    multiple
                    accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.md,.csv,.json,.tsv"
                    onChange={handleFileChange}
                    className="sr-only"
                  />
                </label>

                {uploadedFiles.length > 0 && (
                  <div className="mt-3 divide-y divide-[#EFECE4] rounded-md border border-[#E4E1D9] bg-[#FAF9F6]">
                    {uploadedFiles.map((file, idx) => (
                      <div
                        key={`${file.name}-${idx}`}
                        className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="truncate font-mono text-[#161614]" dir="ltr">
                            {file.name}
                          </span>
                          <span className="shrink-0 text-[#5E5B53] tabular-nums" dir="ltr">
                            · {formatBytes(file.size)}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setUploadedFiles((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="cursor-pointer shrink-0 text-[11px] font-medium text-[#B91C1C] hover:underline"
                        >
                          حذف
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Brand Name + Client Social Pages */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-medium text-[#5E5B53]">
                    نام برند / کسب‌وکار مشتری
                  </label>
                  <input
                    type="text"
                    value={clientBrandName}
                    onChange={(e) => setClientBrandName(e.target.value)}
                    placeholder="مثلاً: HUNA یا استودیو معماری..."
                    className="mt-1.5 w-full rounded-md border border-[#E4E1D9] bg-[#FAF9F6] px-3 py-2 text-xs text-[#161614] focus:border-[#275770] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5E5B53]">
                    صفحه اینستاگرام مشتری
                  </label>
                  <input
                    type="text"
                    value={clientInstagram}
                    onChange={(e) => setClientInstagram(e.target.value)}
                    placeholder="@brand یا لینک اینستاگرام"
                    dir="ltr"
                    className="mt-1.5 w-full rounded-md border border-[#E4E1D9] bg-[#FAF9F6] px-3 py-2 font-mono text-xs text-[#161614] focus:border-[#275770] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5E5B53]">
                    کانال یوتیوب مشتری
                  </label>
                  <input
                    type="text"
                    value={clientYoutube}
                    onChange={(e) => setClientYoutube(e.target.value)}
                    placeholder="@channel یا لینک یوتیوب"
                    dir="ltr"
                    className="mt-1.5 w-full rounded-md border border-[#E4E1D9] bg-[#FAF9F6] px-3 py-2 font-mono text-xs text-[#161614] focus:border-[#275770] focus:outline-none"
                  />
                </div>
              </div>

              {/* Client Goals / Requests */}
              <div>
                <label className="block text-xs font-medium text-[#5E5B53]">
                  خواسته‌ها، اهداف کمپین و نکات مد نظر مشتری
                </label>
                <textarea
                  rows={3}
                  value={clientGoals}
                  onChange={(e) => setClientGoals(e.target.value)}
                  placeholder="مشتری دقیقاً چه می‌خواهد؟ (مثلاً افزایش سفارش اختصاصی، تغییر لحن، تمرکز روی یک محصول خاص، محدودیت‌ها...)"
                  className="mt-1.5 w-full rounded-md border border-[#E4E1D9] bg-[#FAF9F6] p-3 text-xs leading-relaxed text-[#161614] focus:border-[#275770] focus:outline-none"
                />
              </div>
            </div>

            {/* Right Panel: Competitors + Social Audit Trigger */}
            <div className="flex flex-col justify-between space-y-5 rounded-lg border border-[#E4E1D9] bg-white p-6 lg:col-span-5">
              <div className="space-y-4">
                <h2 className="border-b border-[#EFECE4] pb-3 text-lg font-semibold text-[#161614]">
                  ۰۲. لیست رقبا و بررسی اینستاگرام / یوتیوب
                </h2>

                <div>
                  <label className="block text-xs font-medium text-[#5E5B53]">
                    لیست رقبا یا کسب‌وکارهای مشابه (اختیاری)
                  </label>
                  <textarea
                    rows={5}
                    value={competitorsText}
                    onChange={(e) => setCompetitorsText(e.target.value)}
                    placeholder="نام برند، آیدی اینستاگرام یا لینک یوتیوب رقبا را بنویسید. اگر لیست رقیب ندارید این بخش را خالی بگذارید تا سیستم خودش پیدا کند."
                    className="mt-1.5 w-full rounded-md border border-[#E4E1D9] bg-[#FAF9F6] p-3 text-xs leading-relaxed text-[#161614] focus:border-[#275770] focus:outline-none"
                  />
                </div>

                <label className="flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-[#161614]">
                  <input
                    type="checkbox"
                    checked={autoDiscoverCompetitors}
                    onChange={(e) => setAutoDiscoverCompetitors(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[#275770]"
                  />
                  <span>
                    اگر لیست رقبا خالی است (یا ناقص است)، خودکار بر اساس فایل‌ها و اطلاعات مشتری ۳ تا ۵ رقیب واقعی را با جستجوی وب پیدا کن.
                  </span>
                </label>

                <div className="rounded-md border border-[#E4E1D9] bg-[#FAF9F6] p-3.5 text-xs leading-relaxed text-[#5E5B53]">
                  <div className="font-medium text-[#161614]">روش بررسی واقعی صفحات اجتماعی:</div>
                  <p className="mt-1">
                    • <strong className="font-medium text-[#161614]">یوتیوب:</strong> دریافت فید عمومی کانال و آخرین ویدیوها + جستجوی وب و تحلیل ساختار محتوا.
                  </p>
                  <p className="mt-1">
                    • <strong className="font-medium text-[#161614]">اینستاگرام:</strong> جستجوی ایندکس عمومی پیج‌ها، تم‌های محتوایی و منشن‌ها از طریق Google Search Grounding + خواندن فایل‌های Insights/اسکرین‌شات آپلودشده توسط مشتری (بدون آمار جعلی).
                  </p>
                </div>
              </div>

              <div className="space-y-3 pt-2">
                <button
                  type="button"
                  onClick={handleProcessIntake}
                  disabled={isProcessingIntake}
                  className="w-full cursor-pointer whitespace-nowrap rounded-md bg-[#275770] px-4 py-2.5 text-xs font-medium text-white transition-colors hover:bg-[#1D4357] disabled:opacity-50"
                >
                  {isProcessingIntake
                    ? 'در حال بررسی فایل‌ها، کشف رقبا و آنالیز اینستاگرام/یوتیوب...'
                    : 'بررسی فایل‌ها، کشف رقبا و پر کردن اسناد سیستم'}
                </button>

                {intakeError && (
                  <div className="rounded-md border border-[#B91C1C]/30 bg-[#B91C1C]/5 px-3.5 py-2.5 text-xs text-[#B91C1C]">
                    {intakeError}
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* STEP 2: Auto-Populated System Files & Competitor/Social Audit Output */}
          {synthesis && brandFrame && (
            <section aria-labelledby="populated-system-heading" className="space-y-8 border-t border-[#E4E1D9] pt-8">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 id="populated-system-heading" className="text-xl font-semibold text-[#161614]">
                    ۰۳. فایل‌های پرشده سیستم و نتایج ممیزی ({synthesis.client_brand_name})
                  </h2>
                  <p className="mt-1 text-sm text-[#5E5B53]">
                    {synthesis.files_summary}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <span
                    className={`text-xs font-semibold ${
                      intakeApproved ? 'text-[#15803D]' : 'text-[#B45309]'
                    }`}
                  >
                    {intakeApproved
                      ? 'تاییدشده (GOV-01 باز شد)'
                      : 'نیازمند تایید شما (needs_review)'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setIntakeApproved(true)}
                    disabled={!brandAudit?.ready || intakeApproved}
                    className="cursor-pointer whitespace-nowrap rounded-md bg-[#15803D] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#166534] disabled:opacity-50"
                  >
                    {intakeApproved ? 'پرونده تایید شد' : 'تایید اسناد پرشده و شروع زنجیره تولید'}
                  </button>
                  {(teamRole === 'ceo' || teamRole === 'operator') && !isLockedByCeo && (
                    <>
                      <button
                        type="button"
                        disabled={syncBusy}
                        onClick={() => void handleSaveCloudWorkspace('draft')}
                        className="cursor-pointer whitespace-nowrap rounded-md border border-[#275770] bg-white px-3.5 py-2 text-xs font-medium text-[#275770] hover:bg-[#275770]/5 disabled:opacity-50"
                      >
                        ذخیره در فضای مشترک
                      </button>
                      <button
                        type="button"
                        disabled={syncBusy}
                        onClick={() => void handleSaveCloudWorkspace('pending_review')}
                        className="cursor-pointer whitespace-nowrap rounded-md bg-[#275770] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#1D4357] disabled:opacity-50"
                      >
                        ارسال برای بررسی مدیرعامل
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Auto-Filled Brand Frame 7/7 (Editable) + Competitor Discovery Matrix */}
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <div className="rounded-lg border border-[#E4E1D9] bg-white p-5 lg:col-span-5">
                  <div className="flex items-center justify-between border-b border-[#EFECE4] pb-3">
                    <h3 className="text-base font-semibold text-[#161614]">
                      سند Brand Frame ({brandAudit?.filled_count}/{brandAudit?.total_required})
                    </h3>
                    <span className="text-xs text-[#5E5B53]">پرشده خودکار · قابل ویرایش</span>
                  </div>

                  <div className="mt-4 space-y-3">
                    {REQUIRED_BRAND_KEYS.map((key) => (
                      <div key={key} className="space-y-1">
                        <label
                          className="block font-mono text-[11px] font-medium text-[#5E5B53]"
                          dir="ltr"
                        >
                          {key}
                        </label>
                        <input
                          type={key === 'VIDEO_DURATION_SEC' ? 'number' : 'text'}
                          value={brandFrame[key]}
                          onChange={(e) =>
                            setBrandFrame((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    [key]:
                                      key === 'VIDEO_DURATION_SEC'
                                        ? e.target.value === ''
                                          ? ''
                                          : Number(e.target.value)
                                        : e.target.value,
                                  }
                                : prev
                            )
                          }
                          className="w-full rounded-md border border-[#E4E1D9] bg-[#FAF9F6] px-3 py-1.5 text-xs text-[#161614] focus:border-[#275770] focus:outline-none"
                        />
                      </div>
                    ))}
                  </div>
                </div>

                {/* Competitors Table */}
                <div className="rounded-lg border border-[#E4E1D9] bg-white p-5 lg:col-span-7">
                  <div className="flex items-center justify-between border-b border-[#EFECE4] pb-3">
                    <h3 className="text-base font-semibold text-[#161614]">
                      رقبا و کسب‌وکارهای مشابه ({synthesis.competitors.length} مورد)
                    </h3>
                    <span className="text-xs text-[#5E5B53]">
                      ارائه‌شده توسط مشتری یا کشف‌شده با جستجوی وب
                    </span>
                  </div>

                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full border-collapse text-right text-xs">
                      <thead>
                        <tr className="border-b border-[#E4E1D9] text-[#5E5B53]">
                          <th className="py-2 pl-3">برند رقیب</th>
                          <th className="py-2 pl-3">اینستاگرام / یوتیوب</th>
                          <th className="py-2 pl-3">جایگاه فعلی</th>
                          <th className="py-2">مزیت تمایز برای مشتری</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EFECE4]">
                        {synthesis.competitors.map((comp, i) => (
                          <tr key={i} className="align-top">
                            <td className="py-3 pl-3">
                              <div className="font-semibold text-[#161614]">{comp.name}</div>
                              <div className="mt-0.5 text-[11px] text-[#275770]">
                                {comp.source === 'auto_discovered'
                                  ? 'کشف خودکار سیستم'
                                  : 'اعلام‌شده توسط مشتری'}
                              </div>
                            </td>
                            <td className="py-3 pl-3 font-mono text-[11px] text-[#5E5B53]" dir="ltr">
                              <div>IG: {comp.instagram_handle || '—'}</div>
                              <div>YT: {comp.youtube_channel || '—'}</div>
                            </td>
                            <td className="py-3 pl-3 leading-relaxed text-[#5E5B53]">
                              {comp.positioning_summary}
                            </td>
                            <td className="py-3 leading-relaxed text-[#161614]">
                              {comp.differentiation_opportunity}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              {/* Social Audits: Client & Competitors on Instagram & YouTube */}
              <div className="rounded-lg border border-[#E4E1D9] bg-white p-5">
                <h3 className="border-b border-[#EFECE4] pb-3 text-base font-semibold text-[#161614]">
                  تحلیل صفحات اینستاگرام و یوتیوب (مشتری و رقبا)
                </h3>

                <div className="mt-4 divide-y divide-[#EFECE4]">
                  {synthesis.social_audits.map((audit, idx) => (
                    <div key={idx} className="grid grid-cols-1 gap-4 py-4 first:pt-0 last:pb-0 lg:grid-cols-12">
                      <div className="lg:col-span-3">
                        <div className="text-sm font-semibold text-[#161614]">
                          {audit.entity_name}
                        </div>
                        <div className="mt-0.5 text-xs text-[#275770]">
                          {audit.role === 'client' ? 'صفحات خود مشتری' : 'رقیب'}
                        </div>
                        <div className="mt-2 font-mono text-[11px] text-[#5E5B53]" dir="ltr">
                          <div>IG: {audit.instagram_handle || 'نامشخص'}</div>
                          <div>YT: {audit.youtube_channel || 'نامشخص'}</div>
                        </div>
                        <div className="mt-2 text-[11px] text-[#5E5B53]">
                          منبع بررسی: {audit.verification_sources.join(' · ')}
                        </div>
                      </div>

                      <div className="space-y-2 text-xs leading-relaxed lg:col-span-5">
                        <div>
                          <span className="font-semibold text-[#161614]">یافته‌های اینستاگرام: </span>
                          <span className="text-[#5E5B53]">{audit.instagram_findings}</span>
                        </div>
                        <div>
                          <span className="font-semibold text-[#161614]">یافته‌های یوتیوب: </span>
                          <span className="text-[#5E5B53]">{audit.youtube_findings}</span>
                        </div>
                      </div>

                      <div className="space-y-2 text-xs lg:col-span-4">
                        <div>
                          <span className="font-semibold text-[#161614]">تم‌ها و قلاب‌ها: </span>
                          <span className="text-[#5E5B53]">
                            {[...audit.key_content_themes, ...audit.audience_hooks_observed].join(' · ')}
                          </span>
                        </div>
                        <div>
                          <span className="font-semibold text-[#161614]">فرصت‌ها: </span>
                          <span className="text-[#15803D]">
                            {audit.gaps_and_opportunities.join(' · ')}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Live YouTube Feeds & Grounding Citations */}
                {(synthesis.youtube_live_feeds.length > 0 || synthesis.citations.length > 0) && (
                  <div className="mt-5 grid grid-cols-1 gap-4 border-t border-[#EFECE4] pt-4 text-xs lg:grid-cols-2">
                    {synthesis.youtube_live_feeds.length > 0 && (
                      <div>
                        <div className="font-semibold text-[#161614]">
                          ویدیوهای زنده دریافت‌شده از فید یوتیوب:
                        </div>
                        <ul className="mt-2 space-y-1.5 text-[#5E5B53]">
                          {synthesis.youtube_live_feeds.map((feed, fIdx) =>
                            feed.recent_videos.slice(0, 3).map((v, vIdx) => (
                              <li key={`${fIdx}-${vIdx}`}>
                                <a
                                  href={v.link}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-[#275770] hover:underline"
                                >
                                  [{feed.channel_title}] {v.title}
                                </a>
                              </li>
                            ))
                          )}
                        </ul>
                      </div>
                    )}

                    {synthesis.citations.length > 0 && (
                      <div>
                        <div className="font-semibold text-[#161614]">
                          منابع و پیوندهای تاییدشده (Google Search Grounding):
                        </div>
                        <ul className="mt-2 space-y-1 text-[#5E5B53]">
                          {synthesis.citations.slice(0, 6).map((c, cIdx) => (
                            <li key={cIdx} className="truncate">
                              <a
                                href={c.uri}
                                target="_blank"
                                rel="noreferrer"
                                className="text-[#275770] hover:underline"
                                dir="ltr"
                              >
                                {c.title}
                              </a>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* STEP 3: 3-Specialist Chain Execution (No Raw JSON Input!) */}
              <div className="rounded-lg border border-[#E4E1D9] bg-white p-5">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#EFECE4] pb-4">
                  <div>
                    <h3 className="text-lg font-semibold text-[#161614]">
                      ۰۴. اجرای ۳ متخصص روی پرونده پرشده مشتری
                    </h3>
                    <p className="mt-0.5 text-xs text-[#5E5B53]">
                      بدون نیاز به کپی JSON: هر مرحله مستقیم از داده‌های تاییدشده مرحله قبل تغذیه می‌شود.
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <select
                      value={thinkingLevel}
                      onChange={(e) => setThinkingLevel(e.target.value as ThinkingOption)}
                      className="rounded-md border border-[#E4E1D9] bg-[#FAF9F6] px-3 py-1.5 font-mono text-xs text-[#161614]"
                      dir="ltr"
                    >
                      <option value="LOW">ThinkingLevel.LOW</option>
                      <option value="MEDIUM">ThinkingLevel.MEDIUM</option>
                      <option value="HIGH">ThinkingLevel.HIGH</option>
                    </select>
                  </div>
                </div>

                {/* Stage Action Strip */}
                <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
                  {(
                    [
                      {
                        id: 'stage1_market' as StageOption,
                        title: 'متخصص ۱: تحلیلگر بازار',
                        ready: intakeApproved,
                        prereq: 'نیازمند تایید پرونده مشتری در گام بالا',
                      },
                      {
                        id: 'stage2_content' as StageOption,
                        title: 'متخصص ۲: تولیدکننده محتوا',
                        ready: Boolean(approvedStages.stage1_market),
                        prereq: 'نیازمند تایید خروجی متخصص ۱',
                      },
                      {
                        id: 'stage3_scenario' as StageOption,
                        title: 'متخصص ۳: سناریونویس ویدیو',
                        ready: Boolean(approvedStages.stage2_content),
                        prereq: 'نیازمند تایید خروجی متخصص ۲',
                      },
                    ]
                  ).map((st) => {
                    const out = stageOutputs[st.id];
                    const isApp = Boolean(approvedStages[st.id]);
                    const isRunning = runningStage === st.id;
                    return (
                      <div
                        key={st.id}
                        className={`rounded-md border p-4 ${
                          activeStage === st.id
                            ? 'border-[#275770] bg-[#FAF9F6]'
                            : 'border-[#E4E1D9] bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-[#161614]">{st.title}</span>
                          {out && (
                            <span
                              className={`text-[11px] font-semibold ${
                                isApp ? 'text-[#15803D]' : 'text-[#B45309]'
                              }`}
                            >
                              {isApp ? 'تاییدشده' : 'در انتظار تایید'}
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-[11px] text-[#5E5B53]">
                          {st.ready ? 'آماده اجرا با ۱ فراخوانی Gemini 4' : st.prereq}
                        </p>

                        <div className="mt-3 flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={!st.ready || isRunning}
                            onClick={() => void handleRunSpecialist(st.id)}
                            className="cursor-pointer whitespace-nowrap rounded bg-[#275770] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#1D4357] disabled:opacity-40"
                          >
                            {isRunning ? 'در حال اجرا...' : out ? 'اجرای مجدد' : 'اجرای متخصص'}
                          </button>
                          {out && !isApp && (
                            <button
                              type="button"
                              onClick={() =>
                                setApprovedStages((prev) => ({ ...prev, [st.id]: true }))
                              }
                              className="cursor-pointer whitespace-nowrap rounded border border-[#15803D] px-3 py-1.5 text-xs font-medium text-[#15803D] hover:bg-[#15803D]/10"
                            >
                              تایید خروجی (GOV-01)
                            </button>
                          )}
                          {out && (
                            <button
                              type="button"
                              onClick={() => setActiveStage(st.id)}
                              className="cursor-pointer whitespace-nowrap rounded border border-[#E4E1D9] px-2.5 py-1.5 text-xs text-[#5E5B53] hover:text-[#161614]"
                            >
                              نمایش
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {stageError && (
                  <div className="mt-4 rounded-md border border-[#B91C1C]/30 bg-[#B91C1C]/5 px-3.5 py-2.5 text-xs text-[#B91C1C]">
                    {stageError}
                  </div>
                )}

                {/* Human-Readable Output Viewer for Active Stage */}
                {stageOutputs[activeStage] && (
                  <div className="mt-5 rounded-md border border-[#E4E1D9] bg-[#FAF9F6] p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E4E1D9] pb-3 text-xs">
                      <span className="font-semibold text-[#161614]">
                        خروجی خوانا ({stageOutputs[activeStage]?.handoff_packet.stage})
                      </span>
                      <span className="font-mono text-[#5E5B53] tabular-nums" dir="ltr">
                        {stageOutputs[activeStage]?.model} · {stageOutputs[activeStage]?.elapsed_ms}ms ·{' '}
                        {stageOutputs[activeStage]?.usage?.totalTokenCount ?? 0} tokens
                      </span>
                    </div>

                    {activeStage === 'stage1_market' && (
                      <MarketBriefView
                        data={
                          stageOutputs.stage1_market!.handoff_packet
                            .structured_data as MarketIntelligenceBrief
                        }
                      />
                    )}
                    {activeStage === 'stage2_content' && (
                      <ContentPackageView
                        data={
                          stageOutputs.stage2_content!.handoff_packet
                            .structured_data as ContentPackage
                        }
                      />
                    )}
                    {activeStage === 'stage3_scenario' && (
                      <ScenarioScriptView
                        data={
                          stageOutputs.stage3_scenario!.handoff_packet
                            .structured_data as ScenarioScript
                        }
                      />
                    )}
                  </div>
                )}
              </div>
            </section>
          )}
        </div>
      ) : (
        /* Model Matrix Reference Tab */
        <section aria-labelledby="model-matrix-heading">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4">
            <div
              role="tablist"
              aria-label="فیلتر لایه مدل"
              className="inline-flex flex-wrap gap-1 rounded-lg border border-[#E4E1D9] bg-[#EFECE4] p-1"
            >
              {(
                [
                  ['all', 'همه مدل‌ها'],
                  ['free_standard', 'هسته متنی فعال'],
                  ['deterministic_zero_token', 'صفر توکن'],
                  ['paid_upgrade', 'رسانه و استدلال عمیق'],
                  ['legacy_colab', 'مرجع Colab'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={tierFilter === key}
                  onClick={() => setTierFilter(key)}
                  className={`cursor-pointer whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    tierFilter === key
                      ? 'bg-white text-[#161614] shadow-xs'
                      : 'text-[#5E5B53] hover:text-[#161614]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto rounded-lg border border-[#E4E1D9] bg-white">
            <table className="w-full border-collapse text-right text-sm">
              <thead>
                <tr className="border-b border-[#E4E1D9] bg-[#FAF9F6] text-xs font-medium text-[#5E5B53]">
                  <th className="px-4 py-3">شناسه مدل</th>
                  <th className="px-4 py-3">نقش‌های متصل</th>
                  <th className="px-4 py-3">سیاست Thinking / اجرا</th>
                  <th className="px-4 py-3">سقف خروجی و سهمیه</th>
                  <th className="px-4 py-3">دلیل معماری</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE4]">
                {filteredModels.map((item) => (
                  <tr key={item.id} className="align-top transition-colors hover:bg-[#FAF9F6]">
                    <td className="px-4 py-3.5">
                      <div className="font-mono text-xs font-semibold text-[#275770]" dir="ltr">
                        {item.model_id}
                      </div>
                      <div className="mt-1 text-xs font-medium text-[#161614]">
                        {item.display_name}
                      </div>
                      <div className="mt-0.5 text-[11px] text-[#5E5B53]">
                        {TIER_LABELS[item.tier]}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-xs leading-relaxed text-[#161614]">
                      {item.assigned_roles.join(' · ')}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs leading-relaxed text-[#161614]" dir="ltr">
                      {item.thinking_policy}
                    </td>
                    <td className="px-4 py-3.5 text-xs leading-relaxed text-[#5E5B53]">
                      <div className="font-medium text-[#161614] tabular-nums">
                        {item.output_ceiling}
                      </div>
                      <div className="mt-0.5">{item.quota_or_cost_note}</div>
                    </td>
                    <td className="px-4 py-3.5 text-xs leading-relaxed text-[#5E5B53]">
                      {item.rationale_fa}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

function MarketBriefView({ data }: { data: MarketIntelligenceBrief }) {
  return (
    <div className="mt-4 space-y-4 text-xs leading-relaxed text-[#161614]">
      <div>
        <div className="font-semibold">خلاصه زاویه استراتژیک:</div>
        <p className="mt-1 text-[#5E5B53]">{data.executive_angle_summary}</p>
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div>
          <div className="font-semibold">۳ درد اصلی مخاطب:</div>
          <ul className="mt-1 space-y-1 text-[#5E5B53]">
            {data.top_3_pain_points.map((p, i) => (
              <li key={i}>• {p}</li>
            ))}
          </ul>
        </div>
        <div>
          <div className="font-semibold">۳ قلاب پیشنهادی:</div>
          <ul className="mt-1 space-y-1 text-[#5E5B53]">
            {data.recommended_hooks.map((h, i) => (
              <li key={i}>• {h}</li>
            ))}
          </ul>
        </div>
      </div>
      <div>
        <div className="font-semibold">نکات تحویل به تولیدکننده محتوا:</div>
        <p className="mt-1 text-[#5E5B53]">{data.handoff_notes_for_content_creator}</p>
      </div>
    </div>
  );
}

function ContentPackageView({ data }: { data: ContentPackage }) {
  return (
    <div className="mt-4 space-y-4 text-xs leading-relaxed text-[#161614]">
      {data.word_count_audit && (
        <div className="border-b border-[#E4E1D9] pb-2">
          <span className="font-semibold">ممیزی طول متن: </span>
          <span className={data.word_count_audit.compliant ? 'text-[#15803D]' : 'text-[#B45309]'}>
            {data.word_count_audit.word_count} کلمه (محدوده مجاز: {data.word_count_audit.allowed_range})
          </span>
        </div>
      )}
      <div>
        <div className="font-semibold">متن اصلی آماده انتشار:</div>
        <p className="mt-1 whitespace-pre-wrap rounded border border-[#E4E1D9] bg-white p-3 text-[#161614]">
          {data.primary_written_asset}
        </p>
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div>
          <div className="font-semibold">گزینه‌های هوک آغازین:</div>
          <ul className="mt-1 space-y-1 text-[#5E5B53]">
            {data.opening_hook_options.map((h, i) => (
              <li key={i}>• {h}</li>
            ))}
          </ul>
        </div>
        <div>
          <div className="font-semibold">گام‌های روایت گفتاری:</div>
          <ul className="mt-1 space-y-1 text-[#5E5B53]">
            {data.spoken_narrative_beats.map((b, i) => (
              <li key={i}>
                {i + 1}. {b}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

function ScenarioScriptView({ data }: { data: ScenarioScript }) {
  return (
    <div className="mt-4 space-y-4 text-xs leading-relaxed text-[#161614]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-semibold">{data.title}</span>
        <span className="text-[#5E5B53]">
          {data.target_platform} · {data.total_duration_sec} ثانیه
          {data.pacing_audit ? ` · ${data.pacing_audit.estimated_wpm} WPM` : ''}
        </span>
      </div>
      <div className="overflow-x-auto rounded border border-[#E4E1D9] bg-white">
        <table className="w-full border-collapse text-right text-xs">
          <thead>
            <tr className="border-b border-[#E4E1D9] bg-[#FAF9F6] text-[#5E5B53]">
              <th className="px-3 py-2">صحنه</th>
              <th className="px-3 py-2">کارگردانی تصویر</th>
              <th className="px-3 py-2">گفتار (VO)</th>
              <th className="px-3 py-2">متن روی تصویر</th>
              <th className="px-3 py-2">صدا و ریتم</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EFECE4]">
            {data.scenes.map((sc) => (
              <tr key={sc.scene_number} className="align-top">
                <td className="px-3 py-2 font-mono whitespace-nowrap" dir="ltr">
                  #{sc.scene_number} ({sc.timecode})
                </td>
                <td className="px-3 py-2 text-[#5E5B53]">{sc.visual_direction}</td>
                <td className="px-3 py-2 text-[#161614]">{sc.spoken_dialogue}</td>
                <td className="px-3 py-2 text-[#275770]">{sc.on_screen_text}</td>
                <td className="px-3 py-2 text-[#5E5B53]">{sc.audio_pacing_cues}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
