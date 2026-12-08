export type ModelTier = 'free_standard' | 'paid_upgrade' | 'deterministic_zero_token' | 'legacy_colab';

export interface AiModelProfile {
  id: string;
  model_id: string;
  display_name: string;
  assigned_roles: string[];
  tier: ModelTier;
  thinking_policy: string;
  output_ceiling: string;
  quota_or_cost_note: string;
  rationale_fa: string;
}

export const AI_MODEL_MATRIX: AiModelProfile[] = [
  {
    id: 'm-hydrogen',
    model_id: 'gemini-4-hydrogen',
    display_name: 'Gemini 4 Hydrogen (مدل پایه چرخه ۱ تا ۳)',
    assigned_roles: ['Market Analyzer (Stage 1)', 'Content Creator (Stage 2)', 'Scenario Writer (Stage 3)'],
    tier: 'free_standard',
    thinking_policy: 'ThinkingLevel.LOW برای Stage 2 · MEDIUM برای Stage 1 و 3 (بدون thinkingBudget)',
    output_ceiling: '4096 توکن ترکیبی (فکر + JSON خروجی)',
    quota_or_cost_note: 'سازگار با کلید استاندارد AI Studio · اجرای تک‌فراخوانی بدون حلقه Retry',
    rationale_fa:
      'جایگزین مدرن gemini-3.8-flash برای اجرای مستقیم قراردادهای Pydantic/TypeScript با JSON Schema دقیق و مصرف بهینه توکن.',
  },
  {
    id: 'm-flash-lite',
    model_id: 'gemini-3.1-flash-lite',
    display_name: 'Gemini 3.1 Flash-Lite (پالایش و دسته‌بندی انبوه)',
    assigned_roles: ['Triage پیش‌نویس کامنت‌ها', 'خلاصه‌سازی لاگ‌های حجیم'],
    tier: 'free_standard',
    thinking_policy: 'ThinkingLevel.MINIMAL (پیش‌فرض کم‌تأخیر)',
    output_ceiling: '2048 توکن',
    quota_or_cost_note: 'سریع‌ترین گزینه برای پالایش دسته‌های بزرگ قبل از ورود به تحلیل بازار',
    rationale_fa:
      'وقتی فایل Raw_Exports بیش از ۵۰ کامنت دارد، فقط برای فیلتر نویز و خوشه‌بندی اولیه استفاده می‌شود (در حالت عادی پایتون بدون توکن انجام می‌دهد).',
  },
  {
    id: 'm-decision',
    model_id: 'gemini-decision-1',
    display_name: 'Gemini Decision 1 (ممیزی و گیت GOV-01)',
    assigned_roles: ['ممیزی کیفیت قبل از نمایش به CEO', 'امتیازدهی تناسب با صدای برند'],
    tier: 'free_standard',
    thinking_policy: 'Decisions API (v1beta · ai.decisions.create)',
    output_ceiling: 'خروجی کالیبره شده Yes/No و Rubric',
    quota_or_cost_note: 'جایگزین چک‌های کیفی پرامپت‌محور؛ فقط برای تصمیم‌گیری و امتیازدهی دقیق',
    rationale_fa:
      'برای امتیازدهی عینی به خروجی Content Creator (آیا لحن Quiet Luxury حفظ شده؟ آیا تبلیغاتی زرد نیست؟) بدون توهم امتیازی.',
  },
  {
    id: 'm-neon',
    model_id: 'gemini-4-neon',
    display_name: 'Gemini 4 Neon (معماری کد و دیباگ ریشه‌ای)',
    assigned_roles: ['Technical Assistant (فقط در توسعه مهندسی)'],
    tier: 'paid_upgrade',
    thinking_policy: 'ThinkingLevel.HIGH یا XHIGH برای تحلیل چندسندی',
    output_ceiling: '8192 توکن',
    quota_or_cost_note: 'نیازمند کلید Paid Tier در AI Studio · در محیط عادی Hydrogen جایگزین می‌شود',
    rationale_fa:
      'مختص بازبینی معماری، همگام‌سازی کدهای Colab و Edge Functions و حل تعارض اسکیماها.',
  },
  {
    id: 'm-image',
    model_id: 'gemini-3.1-flash-lite-image',
    display_name: 'Nano Banana Lite / 2.1 (استوری‌بورد بصری هونا)',
    assigned_roles: ['پیش‌نمایش بصری چاپ لینوکات و ارگانزا (HUNA Look 01)'],
    tier: 'paid_upgrade',
    thinking_policy: 'aspectRatio: 3:4 یا 9:16 برای ریلز و لوک‌بوک',
    output_ceiling: 'تولید تصویر استوری‌بورد',
    quota_or_cost_note: 'نیازمند کلید Paid Tier · برای برند HUNA با پالت Bone White / Ocean Mist Blue',
    rationale_fa:
      'تولید کانسپت بصری صحنه‌های Scenario Writer پیش از فیلم‌برداری واقعی در ساحل و کارگاه.',
  },
  {
    id: 'm-omni',
    model_id: 'gemini-omni-1.2-flash',
    display_name: 'Gemini Omni 1.2 Flash (پروتوتایپ ریلز ۹:۱۶)',
    assigned_roles: ['نمونه‌سازی حرکت پارچه و موج (HUNA Silent Dialogue)'],
    tier: 'paid_upgrade',
    thinking_policy: 'Interactions API (ai.interactions)',
    output_ceiling: 'کلیپ‌های عمودی ۹:۱۶',
    quota_or_cost_note: 'نیازمند کلید Paid Tier · مکمل خروجی Kling / فیلم‌برداری واقعی',
    rationale_fa:
      'تبدیل مستقیم SceneRowهای ScenarioScript به پیش‌نمایش ویدیویی کوتاه برای تایید کارگردانی.',
  },
  {
    id: 'm-zero',
    model_id: 'deterministic-python-ts',
    display_name: 'موتور قطعی صفر-توکن (Python + TypeScript)',
    assigned_roles: [
      'Stage 0 Ingestion',
      'Handoff Bus',
      'Brand Frame 7/7 Gate',
      'Word-Count & WPM Audit',
      'export_world_state.py',
    ],
    tier: 'deterministic_zero_token',
    thinking_policy: '۰ توکن LLM — ۱۰۰٪ قطعی و تکرارپذیر',
    output_ceiling: 'نامحدود ($0/month)',
    quota_or_cost_note: 'سقف رایگان واقعی: صفر تماس هوش مصنوعی برای کارهای مکانیکی',
    rationale_fa:
      'اصل بنیادین کل پروژه: هر کاری که با Regex، Pydantic و منطق قطعی انجام شود هرگز نباید به مدل زبانی سپرده شود.',
  },
  {
    id: 'm-legacy-38',
    model_id: 'gemini-3.8-flash',
    display_name: 'Gemini 3.8 Flash (پروفایل قدیمی Colab)',
    assigned_roles: ['نسخه مرجع در نوت‌بوک قبلی Colab'],
    tier: 'legacy_colab',
    thinking_policy: 'کپ ۴/۵ RPM و ۲۰ RPD در Free Tier + نیاز به max_output_tokens >= 4096',
    output_ceiling: 'در نوت‌بوک قدیمی به اشتباه 800 بود و JSON قطع می‌شد (GAP-02)',
    quota_or_cost_note: 'محدودیت شدید سهمیه روزانه و خطای 503 در اجرای پشت‌سرهم با retry',
    rationale_fa:
      'نگهداری‌شده صرفاً برای سازگاری با کلید Free Tier کولب؛ در مدل جدید با ceiling 4096 و تک‌فراخوانی مهار شده است.',
  },
];

export interface CanonicalModelDoc {
  id: string;
  name: string;
  layer: 'Governance & Tenant' | 'Ingestion Bus' | 'Handoff & Gate' | 'Specialist Outputs' | 'WORLD OF YOU';
  purpose_fa: string;
  fixed_gaps: string[];
  ts_definition: string;
  pydantic_definition: string;
}

export const CANONICAL_MODEL_CATALOG: CanonicalModelDoc[] = [
  {
    id: 'TenantConfig',
    name: 'TenantConfig & BrandFrame',
    layer: 'Governance & Tenant',
    purpose_fa: 'جداسازی کامل زیرساخت مادر (TEAM ASSISTANTS با 0/7 خالی) از برندهای زیرمجموعه (مثل HUNA با 7/7 فعال) طبق REP-03.',
    fixed_gaps: ['GAP-04: حذف مسیر هاردکد شده MyDrive/Team Assistance', 'Pre-Flight Gate قطعی روی 7 کلید اجباری'],
    ts_definition: `export interface TenantConfig {
  tenant_key: 'parent' | 'huna';
  tenant_name: string;
  drive_folder_id: string | null;
  local_mount_path: string;
  control_sheet_title: string;
  supports_all_drives: boolean;
}

export interface BrandFrame {
  COMPANY_NICHE: string;
  TARGET_AUDIENCE: string;
  BRAND_VOICE: string;
  BRAND_COLORS: string;
  TARGET_FORMAT: string;
  VIDEO_FORMAT: string;
  VIDEO_DURATION_SEC: number | '';
}`,
    pydantic_definition: `class TenantConfig(BaseModel):
    tenant_key: Literal["parent", "huna"]
    tenant_name: str
    drive_folder_id: Optional[str] = None
    local_mount_path: str
    control_sheet_title: str
    supports_all_drives: bool = True

class BrandFrame(BaseModel):
    COMPANY_NICHE: str = Field(min_length=1)
    TARGET_AUDIENCE: str = Field(min_length=1)
    BRAND_VOICE: str = Field(min_length=1)
    BRAND_COLORS: str = Field(min_length=1)
    TARGET_FORMAT: str = Field(min_length=1)
    VIDEO_FORMAT: str = Field(min_length=1)
    VIDEO_DURATION_SEC: int = Field(gt=0)`,
  },
  {
    id: 'UnifiedSocialBatch',
    name: 'SocialCommentItem, SocialDataPacket & UnifiedSocialBatch',
    layer: 'Ingestion Bus',
    purpose_fa: 'قرارداد واحد ورودی Stage 0 که هم خروجی YouTube Data API v3 و هم فایل‌های CSV/JSON پوشه Raw_Exports را یکسان می‌کند.',
    fixed_gaps: ['GAP-01: یکسان‌سازی نام فیلدها بین 5_cells.py، latest_unified_social_batch.json و نوت‌بوک ماژولار'],
    ts_definition: `export interface SocialCommentItem {
  item_id: string;
  author: string;
  text: string;
  like_count: number;
  published_at: string | null;
  source?: string;
}

export interface SocialDataPacket {
  source_platform: string;
  source_identifier: string;
  title: string;
  collected_at_utc: string;
  view_count: number | null;
  like_count: number | null;
  comment_count: number | null;
  items: SocialCommentItem[];
}

export interface UnifiedSocialBatch {
  batch_id: string;
  created_at_utc: string;
  total_sources: number;
  total_items: number;
  packets: SocialDataPacket[];
}`,
    pydantic_definition: `class SocialCommentItem(BaseModel):
    item_id: str
    author: str
    text: str
    like_count: int = 0
    published_at: Optional[str] = None
    source: str = "unknown"

class SocialDataPacket(BaseModel):
    source_platform: str
    source_identifier: str
    title: str = ""
    collected_at_utc: str = Field(
        default_factory=lambda: datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    )
    view_count: Optional[int] = None
    like_count: Optional[int] = None
    comment_count: Optional[int] = None
    items: List[SocialCommentItem] = Field(default_factory=list)

class UnifiedSocialBatch(BaseModel):
    batch_id: str = Field(default_factory=lambda: f"batch_{int(datetime.now(timezone.utc).timestamp())}")
    created_at_utc: str = Field(
        default_factory=lambda: datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    )
    total_sources: int = 0
    total_items: int = 0
    packets: List[SocialDataPacket] = Field(default_factory=list)`,
  },
  {
    id: 'HandoffPacket',
    name: 'HandoffPacket & CeoGateRecord',
    layer: 'Handoff & Gate',
    purpose_fa: 'پاکت استاندارد دست‌به‌دست کردن خروجی بین Stage 0 تا Stage 3، همگام با /ceo KV و export_world_state.py.',
    fixed_gaps: [
      'GAP-01: رفع خطای تایپی خراب‌شده در سلول پچ نوت‌بوک (Field(d ... و .lisup)',
      'GAP-01: افزودن handoff_id و timestamp_utc و 04_final_scenario واحد',
      'GAP-02: قفل پیش‌فرض status="needs_review" برای اجرای سخت‌گیرانه GOV-01',
    ],
    ts_definition: `export type PipelineStage =
  | '01_data_to_market'
  | '02_market_to_content'
  | '03_content_to_scenario'
  | '04_final_scenario';

export type GateStatus = 'needs_review' | 'approved' | 'revision_requested';

export interface HandoffPacket<T = Record<string, unknown>> {
  handoff_id: string;
  stage: PipelineStage;
  timestamp_utc: string;
  sender: string;
  recipient: string;
  status: GateStatus;
  leader_notes: string | null;
  summary_markdown: string;
  structured_data: T;
}`,
    pydantic_definition: `PipelineStage = Literal[
    "01_data_to_market",
    "02_market_to_content",
    "03_content_to_scenario",
    "04_final_scenario",
]
GateStatus = Literal["needs_review", "approved", "revision_requested"]

class HandoffPacket(BaseModel):
    handoff_id: str = Field(default_factory=lambda: f"ho_{uuid.uuid4().hex[:10]}")
    stage: PipelineStage
    timestamp_utc: str = Field(
        default_factory=lambda: datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    )
    sender: str
    recipient: str
    status: GateStatus = "needs_review"
    leader_notes: Optional[str] = None
    summary_markdown: str
    structured_data: Dict[str, Any] = Field(default_factory=dict)`,
  },
  {
    id: 'MarketIntelligenceBrief',
    name: 'MarketIntelligenceBrief (Specialist #1)',
    layer: 'Specialist Outputs',
    purpose_fa: 'خروجی ساختاریافته تحلیلگر بازار با قانون منع توهم آماری (PIL-01) و ۳ قلاب متفاوت.',
    fixed_gaps: ['GAP-01: تثبیت نام top_3_pain_points و ممنوعیت اختراع آمار'],
    ts_definition: `export interface MarketIntelligenceBrief {
  executive_angle_summary: string;
  top_3_pain_points: string[];
  recommended_hooks: string[];
  key_proof_points: string[];
  handoff_notes_for_content_creator: string;
}`,
    pydantic_definition: `class MarketIntelligenceBrief(BaseModel):
    executive_angle_summary: str = Field(
        description="2-3 crisp sentences defining the core market opportunity and strategic thesis"
    )
    top_3_pain_points: List[str] = Field(
        description="Top 3 specific, concrete audience frustrations grounded strictly in input data"
    )
    recommended_hooks: List[str] = Field(
        description="3 distinct entry angles (curiosity, problem-solution, contrarian)"
    )
    key_proof_points: List[str] = Field(
        description="Verified facts, metrics, or customer quotes present in input data"
    )
    handoff_notes_for_content_creator: str = Field(
        description="Tone cues, keywords to emphasize, and pitfalls to avoid"
    )`,
  },
  {
    id: 'ContentPackage',
    name: 'ContentPackage & WordCountAudit (Specialist #2)',
    layer: 'Specialist Outputs',
    purpose_fa: 'بسته کپی و متن نهایی همراه با ممیزی صفر-توکن تعداد کلمات مطابق TARGET_FORMAT و سقف گفتار.',
    fixed_gaps: [
      'GAP-01: یکسان‌سازی spoken_narrative_beats',
      'GAP-02: الحاق word_count_audit و ساده‌سازی منطق وضعیت GOV-01 بدون ternary تودرتو',
    ],
    ts_definition: `export interface WordCountAudit {
  word_count: number;
  allowed_range: string;
  max_spoken_words_at_150wpm: number;
  compliant: boolean;
}

export interface ContentPackage {
  opening_hook_options: string[];
  primary_written_asset: string;
  spoken_narrative_beats: string[];
  cta_options: string[];
  handoff_notes_for_scenario_writer: string;
  word_count_audit?: WordCountAudit;
}`,
    pydantic_definition: `class WordCountAudit(BaseModel):
    word_count: int
    allowed_range: str
    max_spoken_words_at_150wpm: int
    compliant: bool

class ContentPackage(BaseModel):
    opening_hook_options: List[str] = Field(
        description="3 scroll-stopping opening lines aligned to target pain points"
    )
    primary_written_asset: str = Field(
        description="Complete publication-ready body copy with zero generic AI filler"
    )
    spoken_narrative_beats: List[str] = Field(
        description="Ordered key talking points for the Scenario Writer"
    )
    cta_options: List[str] = Field(description="1-2 tailored, natural calls to action")
    handoff_notes_for_scenario_writer: str = Field(
        description="Visual tone cues, focal points, and pacing guidance"
    )`,
  },
  {
    id: 'ScenarioScript',
    name: 'SceneRow & ScenarioScript (Specialist #3)',
    layer: 'Specialist Outputs',
    purpose_fa: 'استوری‌بورد صحنه‌به‌صحنه ویدیو با قلاب ۳ ثانیه اول، پالت رنگی برند و ریتم ۱۳۰ تا ۱۵۰ کلمه بر دقیقه.',
    fixed_gaps: [
      'GAP-01: ادغام نهایی به عنوان خروجی stage="04_final_scenario"',
      'GAP-02: حذف status="approved" هاردکد شده؛ انتظار تایید CEO قبل از انتشار',
    ],
    ts_definition: `export interface SceneRow {
  scene_number: number;
  timecode: string;
  visual_direction: string;
  spoken_dialogue: string;
  on_screen_text: string;
  audio_pacing_cues: string;
}

export interface ScenarioScript {
  title: string;
  target_platform: string;
  total_duration_sec: number;
  scenes: SceneRow[];
  production_checklist: string[];
}`,
    pydantic_definition: `class SceneRow(BaseModel):
    scene_number: int = Field(description="Sequential scene number starting at 1")
    timecode: str = Field(description="Start and end timestamp, e.g., 0:00-0:03")
    visual_direction: str = Field(description="Concrete framing, camera movement, or B-roll")
    spoken_dialogue: str = Field(description="Exact voiceover paced at ~130-150 WPM")
    on_screen_text: str = Field(description="Concise on-screen caption or callout")
    audio_pacing_cues: str = Field(description="Vocal energy, SFX, music mood, and transitions")

class ScenarioScript(BaseModel):
    title: str
    target_platform: str
    total_duration_sec: int = Field(gt=0)
    scenes: List[SceneRow]
    production_checklist: List[str]`,
  },
  {
    id: 'WorldState',
    name: 'WorldState & WorldAlert (WORLD OF YOU)',
    layer: 'WORLD OF YOU',
    purpose_fa: 'اسکیمای تلمتری عمومی (/world) با XP تکرارناپذیر (Idempotent) و هشدار توقف ۲۴ ساعته گیت بدون افشای داده‌های محرمانه.',
    fixed_gaps: ['GAP-03: همگام‌سازی دوطرفه با Cloudflare KV (ceo_state) و Drive Agent_Handoffs'],
    ts_definition: `export interface WorldState {
  schema_version: '1.1.0';
  generated_at_utc: string;
  active_tenant: string;
  pipeline_governance: {
    auto_approve: false;
    brand_frame_filled: number;
    brand_frame_total: 7;
  };
  team_metrics: {
    total_team_xp: number;
    completed_chains: number;
    active_bottlenecks: number;
  };
  handoff_queue: Array<{
    handoff_id: string;
    stage: PipelineStage;
    from: string;
    to: string;
    status: GateStatus;
    timestamp_utc: string;
    age_hours: number;
    stalled_over_24h: boolean;
  }>;
  alerts: WorldAlert[];
}`,
    pydantic_definition: `class WorldAlert(BaseModel):
    code: Literal["GATE_STALLED_24H", "BRAND_FRAME_INCOMPLETE", "TEST_BATCH_ACTIVE"]
    severity: Literal["critical", "medium", "info"]
    zone: str
    stage: Optional[PipelineStage] = None
    age_hours: Optional[float] = None

class WorldState(BaseModel):
    schema_version: Literal["1.1.0"] = "1.1.0"
    generated_at_utc: str
    active_tenant: str
    pipeline_governance: Dict[str, Any]
    team_metrics: Dict[str, int]
    handoff_queue: List[Dict[str, Any]]
    alerts: List[WorldAlert] = Field(default_factory=list)`,
  },
  {
    id: 'ClientIntakeSynthesis',
    name: 'ClientIntakeSynthesis, CompetitorProfile & SocialChannelAudit',
    layer: 'Ingestion Bus',
    purpose_fa:
      'مدل ورودی هوشمند مشتری: فایل‌های آپلودشده + خواسته‌های مشتری + کشف خودکار رقبا + بررسی صفحات اینستاگرام و یوتیوب برای پر کردن خودکار BrandFrame و 01_data_to_market.',
    fixed_gaps: [
      'حذف نیاز به ورود دستی JSON خام توسط کاربر',
      'اتصال مستقیم کشف رقبا (Google Search Grounding) و بررسی کانال یوتیوب/اینستاگرام به Stage 0',
    ],
    ts_definition: `export interface CompetitorProfile {
  name: string;
  source: 'client_provided' | 'auto_discovered';
  instagram_handle: string;
  youtube_channel: string;
  positioning_summary: string;
  differentiation_opportunity: string;
}

export interface SocialChannelAudit {
  entity_name: string;
  role: 'client' | 'competitor';
  instagram_handle: string;
  youtube_channel: string;
  verification_sources: string[];
  instagram_findings: string;
  youtube_findings: string;
  key_content_themes: string[];
  audience_hooks_observed: string[];
  gaps_and_opportunities: string[];
}`,
    pydantic_definition: `class CompetitorProfile(BaseModel):
    name: str
    source: Literal["client_provided", "auto_discovered"]
    instagram_handle: str
    youtube_channel: str
    positioning_summary: str
    differentiation_opportunity: str

class SocialChannelAudit(BaseModel):
    entity_name: str
    role: Literal["client", "competitor"]
    instagram_handle: str
    youtube_channel: str
    verification_sources: List[str]
    instagram_findings: str
    youtube_findings: str
    key_content_themes: List[str]
    audience_hooks_observed: List[str]
    gaps_and_opportunities: List[str]`,
  },
];

export interface GapResolutionItem {
  gap_id: string;
  severity: 'critical' | 'high';
  title_fa: string;
  broken_before: string;
  fixed_now: string;
}

export const GAP_RESOLUTION_AUDIT: GapResolutionItem[] = [
  {
    gap_id: 'BUG-SYNTAX',
    severity: 'critical',
    title_fa: 'خطای نحوی و بریدگی کد در سلول پچ نوت‌بوک Colab',
    broken_before:
      'در سلول -IExg2DkBHDS کلاس HandoffPacket وسط Field(d دچار بریدگی و ترکیب با کوئری درایو شده بود و متد _DRIVE_SVC.files().lisup کرش SyntaxError می‌داد.',
    fixed_now:
      'ماژول Pydantic واحد (team_assistance_models.py) با قرارداد کامل HandoffPacket و متد صحیح _DRIVE_SVC.files().list بازنویسی و اعتبارسنجی شد.',
  },
  {
    gap_id: 'GAP-01',
    severity: 'critical',
    title_fa: 'ناهمخوانی نام‌گذاری مدل‌ها و فایل خروجی Stage 3',
    broken_before:
      'سلول ۴ اصلی handoff_id نداشت و timestamp می‌زد، اسکریپت ۵ سلولی 04_scenario_production و top_pain_points می‌ساخت، در حالی که export_world_state.py دنبال handoff_id، timestamp_utc و 04_final_scenario.json می‌گشت.',
    fixed_now:
      'همه قراردادها روی handoff_id، timestamp_utc، top_3_pain_points، spoken_narrative_beats و 04_final_scenario قفل شدند و نرمالایزر خودکار برای فایل‌های قدیمی اضافه شد.',
  },
  {
    gap_id: 'GAP-02',
    severity: 'critical',
    title_fa: 'دور زدن گیت تایید مدیرعامل (GOV-01) و برش JSON مدل‌های Thinking',
    broken_before:
      'در سلول ۱۱ خروجی Stage 3 به صورت هاردکد status="approved" ثبت می‌شد، در سلول ۱۲ پیش‌فرض auto_approve=True بود و سقف max_output_tokens=800 خروجی‌های دارای thinkingTokens را نصفه می‌برید.',
    fixed_now:
      'تمامی مراحل به طور پیش‌فرض روی needs_review قفل شدند، سقف خروجی حداقل 4096 توکن تعیین شد و در پلتفرم جدید Gemini 4 از ThinkingLevel به جای thinkingBudget استفاده می‌شود.',
  },
  {
    gap_id: 'GAP-04',
    severity: 'high',
    title_fa: 'عدم تطابق نام تابع سوییچ برند (set_active_tenant vs resolve_tenant_workspace)',
    broken_before:
      'سلول‌های پایانی نوت‌بوک تابع resolve_tenant_workspace("huna") را صدا می‌زدند که پس از بازنویسی به set_active_tenant("huna") خطای NameError ایجاد می‌کرد.',
    fixed_now:
      'مدل TenantConfig یکپارچه شد و هر دو نام set_active_tenant و alias سازگار resolve_tenant_workspace در ماژول پایتون پشتیبانی می‌شوند.',
  },
];
