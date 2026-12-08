export type TenantKey = 'parent' | 'huna';

export type PipelineStage =
  | '01_data_to_market'
  | '02_market_to_content'
  | '03_content_to_scenario'
  | '04_final_scenario';

export type GateStatus = 'needs_review' | 'approved' | 'revision_requested';

export interface TenantConfig {
  tenant_key: TenantKey;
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
}

export interface BrandFrameAudit {
  filled_count: number;
  total_required: number;
  missing_keys: Array<keyof BrandFrame>;
  ready: boolean;
  errors: string[];
}

export interface SocialCommentItem {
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
}

export interface AgentMessageEnvelope {
  message_id: string;
  timestamp_utc: string;
  sender: string;
  recipient: string;
  stage: PipelineStage;
  status: 'ready' | GateStatus;
  payload: UnifiedSocialBatch;
}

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
}

export interface MarketIntelligenceBrief {
  executive_angle_summary: string;
  top_3_pain_points: string[];
  recommended_hooks: string[];
  key_proof_points: string[];
  handoff_notes_for_content_creator: string;
}

export interface WordCountAudit {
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
}

export interface SceneRow {
  scene_number: number;
  timecode: string;
  visual_direction: string;
  spoken_dialogue: string;
  on_screen_text: string;
  audio_pacing_cues: string;
}

export interface PacingAudit {
  total_spoken_words: number;
  target_duration_sec: number;
  estimated_wpm: number;
  within_130_150_wpm: boolean;
  has_three_sec_hook: boolean;
}

export interface ScenarioScript {
  title: string;
  target_platform: string;
  total_duration_sec: number;
  scenes: SceneRow[];
  production_checklist: string[];
  pacing_audit?: PacingAudit;
}

export interface CeoGateRecord {
  handoff_id: string | null;
  status: GateStatus;
  notes: string;
  updated_at: string;
  source: 'ceo_web_gate' | 'colab_pipeline' | 'model_studio';
}

export interface CeoKvState {
  gates: Partial<Record<PipelineStage, CeoGateRecord>>;
  history: Array<{
    gate_id: string;
    handoff_id: string | null;
    action: GateStatus;
    notes: string;
    ts: string;
  }>;
  updated_at: string | null;
}

export interface WorldAlert {
  code: 'GATE_STALLED_24H' | 'BRAND_FRAME_INCOMPLETE' | 'TEST_BATCH_ACTIVE';
  severity: 'critical' | 'medium' | 'info';
  zone: string;
  stage?: PipelineStage;
  age_hours?: number;
  message?: string;
}

export interface WorldState {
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
}

export const REQUIRED_BRAND_KEYS: Array<keyof BrandFrame> = [
  'COMPANY_NICHE',
  'TARGET_AUDIENCE',
  'BRAND_VOICE',
  'BRAND_COLORS',
  'TARGET_FORMAT',
  'VIDEO_FORMAT',
  'VIDEO_DURATION_SEC',
];

export const CANONICAL_STAGES: PipelineStage[] = [
  '01_data_to_market',
  '02_market_to_content',
  '03_content_to_scenario',
  '04_final_scenario',
];

export function validateBrandFrame(frame: Partial<BrandFrame>): BrandFrameAudit {
  const missing_keys: Array<keyof BrandFrame> = [];
  const errors: string[] = [];

  for (const key of REQUIRED_BRAND_KEYS) {
    const val = frame[key];
    if (val === undefined || val === null || String(val).trim() === '') {
      missing_keys.push(key);
    }
  }

  if (
    frame.VIDEO_DURATION_SEC !== undefined &&
    frame.VIDEO_DURATION_SEC !== '' &&
    (!Number.isInteger(Number(frame.VIDEO_DURATION_SEC)) ||
      Number(frame.VIDEO_DURATION_SEC) <= 0)
  ) {
    errors.push('VIDEO_DURATION_SEC باید یک عدد صحیح مثبت (بر حسب ثانیه) باشد.');
  }

  const filled_count = REQUIRED_BRAND_KEYS.length - missing_keys.length;
  return {
    filled_count,
    total_required: REQUIRED_BRAND_KEYS.length,
    missing_keys,
    ready: missing_keys.length === 0 && errors.length === 0,
    errors,
  };
}

export function countMultilingualWords(text: string): number {
  const matches = text.match(/[\p{L}\p{N}]+(?:['’\-_][\p{L}\p{N}]+)*/gu);
  return matches ? matches.length : 0;
}

export function validateWordCountCompliance(
  text: string,
  targetFormat: string,
  videoDurationSec: number
): WordCountAudit {
  const word_count = countMultilingualWords(text);
  const max_spoken_words_at_150wpm = Math.max(
    1,
    Math.floor((videoDurationSec / 60.0) * 150)
  );

  const rangeMatch = targetFormat.match(/(\d+)\s*(?:تا|[-–]|to)\s*(\d+)\s*(?:کلمه|words?)/iu);
  const maxMatch = targetFormat.match(/(?:حداکثر|max|under|<=)\s*(\d+)\s*(?:کلمه|words?)/iu);

  let minAllowed = 1;
  let maxAllowed = max_spoken_words_at_150wpm;

  if (rangeMatch) {
    minAllowed = Number(rangeMatch[1]);
    maxAllowed = Number(rangeMatch[2]);
  } else if (maxMatch) {
    maxAllowed = Number(maxMatch[1]);
  }

  const isReel = /reel|ریلز/i.test(targetFormat);
  const effectiveMax = isReel
    ? Math.min(maxAllowed, max_spoken_words_at_150wpm)
    : maxAllowed;

  return {
    word_count,
    allowed_range: `${minAllowed}-${effectiveMax}`,
    max_spoken_words_at_150wpm,
    compliant: word_count >= minAllowed && word_count <= effectiveMax,
  };
}

export function validateScenarioPacing(script: ScenarioScript): PacingAudit {
  const allDialogue = script.scenes.map((s) => s.spoken_dialogue).join(' ');
  const total_spoken_words = countMultilingualWords(allDialogue);
  const minutes = Math.max(script.total_duration_sec, 1) / 60;
  const estimated_wpm = Math.round(total_spoken_words / minutes);
  const firstScene = script.scenes[0];
  const has_three_sec_hook = Boolean(
    firstScene &&
      (/0:00/.test(firstScene.timecode) || firstScene.scene_number === 1) &&
      firstScene.visual_direction.trim().length > 0
  );

  return {
    total_spoken_words,
    target_duration_sec: script.total_duration_sec,
    estimated_wpm,
    within_130_150_wpm: estimated_wpm >= 110 && estimated_wpm <= 165,
    has_three_sec_hook,
  };
}

export interface ValidationIssue {
  level: 'error' | 'warning' | 'normalized';
  field: string;
  message: string;
}

export interface ContractValidationResult {
  detected_type:
    | 'HandoffPacket'
    | 'UnifiedSocialBatch'
    | 'AgentMessageEnvelope'
    | 'MarketIntelligenceBrief'
    | 'ContentPackage'
    | 'ScenarioScript'
    | 'Unknown';
  valid: boolean;
  issues: ValidationIssue[];
  normalized_json: Record<string, unknown> | null;
}

export function validateAndNormalizePayload(rawInput: string): ContractValidationResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawInput);
  } catch (err) {
    return {
      detected_type: 'Unknown',
      valid: false,
      issues: [
        {
          level: 'error',
          field: '$',
          message: `JSON نامعتبر است: ${err instanceof Error ? err.message : 'Syntax error'}`,
        },
      ],
      normalized_json: null,
    };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      detected_type: 'Unknown',
      valid: false,
      issues: [{ level: 'error', field: '$', message: 'ریشه JSON باید یک Object باشد.' }],
      normalized_json: null,
    };
  }

  const obj = { ...(parsed as Record<string, unknown>) };
  const issues: ValidationIssue[] = [];

  if ('payload' in obj && 'sender' in obj && 'recipient' in obj) {
    const reqKeys = ['message_id', 'timestamp_utc', 'sender', 'recipient', 'status', 'payload'];
    for (const k of reqKeys) {
      if (!(k in obj)) {
        issues.push({ level: 'error', field: k, message: `فیلد الزامی ${k} موجود نیست.` });
      }
    }
    return {
      detected_type: 'AgentMessageEnvelope',
      valid: issues.every((i) => i.level !== 'error'),
      issues,
      normalized_json: obj,
    };
  }

  if ('stage' in obj && 'structured_data' in obj) {
    if (!obj.handoff_id) {
      obj.handoff_id = `ho_${String(obj.stage || 'auto')}`;
      issues.push({
        level: 'warning',
        field: 'handoff_id',
        message: 'فیلد handoff_id در فایل اصلی نبود (GAP-01)؛ مقدار استاندارد تولید شد.',
      });
    }
    if (!obj.timestamp_utc && typeof obj.timestamp === 'string') {
      obj.timestamp_utc = obj.timestamp;
      delete obj.timestamp;
      issues.push({
        level: 'normalized',
        field: 'timestamp -> timestamp_utc',
        message: 'کلید قدیمی timestamp به timestamp_utc یکسان‌سازی شد (GAP-01).',
      });
    } else if (!obj.timestamp_utc) {
      issues.push({ level: 'error', field: 'timestamp_utc', message: 'فیلد timestamp_utc الزامی است.' });
    }

    if (obj.stage === '04_scenario_production' || obj.stage === '03_final_scenario') {
      issues.push({
        level: 'normalized',
        field: 'stage',
        message: `نام قدیمی مرحله (${String(obj.stage)}) به 04_final_scenario تبدیل شد (GAP-01).`,
      });
      obj.stage = '04_final_scenario';
    } else if (!CANONICAL_STAGES.includes(obj.stage as PipelineStage)) {
      issues.push({
        level: 'error',
        field: 'stage',
        message: `مقدار stage نامعتبر است: ${String(obj.stage)}`,
      });
    }

    if (obj.status === 'rejected') {
      obj.status = 'revision_requested';
      issues.push({
        level: 'normalized',
        field: 'status',
        message: "وضعیت 'rejected' به استاندارد 'revision_requested' هم‌تراز شد.",
      });
    } else if (
      obj.status !== 'needs_review' &&
      obj.status !== 'approved' &&
      obj.status !== 'revision_requested'
    ) {
      issues.push({
        level: 'error',
        field: 'status',
        message: `وضعیت '${String(obj.status)}' خارج از قرارداد GOV-01 است.`,
      });
    }

    if (typeof obj.summary_markdown !== 'string') {
      issues.push({
        level: 'error',
        field: 'summary_markdown',
        message: 'فیلد summary_markdown باید رشته متنی باشد (Step 3.5 fix).',
      });
    }

    return {
      detected_type: 'HandoffPacket',
      valid: issues.every((i) => i.level !== 'error'),
      issues,
      normalized_json: obj,
    };
  }

  if ('packets' in obj) {
    if (!obj.batch_id) {
      obj.batch_id = `batch_${Date.now()}`;
      issues.push({
        level: 'warning',
        field: 'batch_id',
        message: 'فیلد batch_id در نسخه قدیمی وجود نداشت و ساخته شد.',
      });
    }
    if (!obj.created_at_utc && typeof obj.batch_timestamp === 'string') {
      obj.created_at_utc = obj.batch_timestamp;
      delete obj.batch_timestamp;
      issues.push({
        level: 'normalized',
        field: 'batch_timestamp -> created_at_utc',
        message: 'تبدیل batch_timestamp به created_at_utc انجام شد.',
      });
    }
    if (obj.total_sources === undefined && obj.total_packets !== undefined) {
      obj.total_sources = obj.total_packets;
      delete obj.total_packets;
      issues.push({
        level: 'normalized',
        field: 'total_packets -> total_sources',
        message: 'فیلد total_packets به total_sources نگاشت شد.',
      });
    }
    if (obj.total_items === undefined && obj.total_comments !== undefined) {
      obj.total_items = obj.total_comments;
      delete obj.total_comments;
      issues.push({
        level: 'normalized',
        field: 'total_comments -> total_items',
        message: 'فیلد total_comments به total_items نگاشت شد.',
      });
    }
    return {
      detected_type: 'UnifiedSocialBatch',
      valid: issues.every((i) => i.level !== 'error'),
      issues,
      normalized_json: obj,
    };
  }

  if ('executive_angle_summary' in obj) {
    if (!Array.isArray(obj.top_3_pain_points) && Array.isArray(obj.top_pain_points)) {
      obj.top_3_pain_points = obj.top_pain_points;
      delete obj.top_pain_points;
      issues.push({
        level: 'normalized',
        field: 'top_pain_points -> top_3_pain_points',
        message: 'نام فیلد از 5_cells.py به قرارداد استاندارد MarketIntelligenceBrief تبدیل شد.',
      });
    }
    for (const req of [
      'executive_angle_summary',
      'top_3_pain_points',
      'recommended_hooks',
      'key_proof_points',
      'handoff_notes_for_content_creator',
    ]) {
      if (!(req in obj)) {
        issues.push({ level: 'error', field: req, message: `فیلد الزامی ${req} موجود نیست.` });
      }
    }
    return {
      detected_type: 'MarketIntelligenceBrief',
      valid: issues.every((i) => i.level !== 'error'),
      issues,
      normalized_json: obj,
    };
  }

  if ('primary_written_asset' in obj) {
    if (!Array.isArray(obj.spoken_narrative_beats) && Array.isArray(obj.core_narrative_beats)) {
      obj.spoken_narrative_beats = obj.core_narrative_beats;
      delete obj.core_narrative_beats;
      issues.push({
        level: 'normalized',
        field: 'core_narrative_beats -> spoken_narrative_beats',
        message: 'فیلد core_narrative_beats به spoken_narrative_beats یکسان‌سازی شد.',
      });
    }
    for (const req of [
      'opening_hook_options',
      'primary_written_asset',
      'spoken_narrative_beats',
      'cta_options',
      'handoff_notes_for_scenario_writer',
    ]) {
      if (!(req in obj)) {
        issues.push({ level: 'error', field: req, message: `فیلد الزامی ${req} موجود نیست.` });
      }
    }
    return {
      detected_type: 'ContentPackage',
      valid: issues.every((i) => i.level !== 'error'),
      issues,
      normalized_json: obj,
    };
  }

  if ('scenes' in obj) {
    for (const req of ['title', 'target_platform', 'total_duration_sec', 'scenes', 'production_checklist']) {
      if (!(req in obj)) {
        issues.push({ level: 'error', field: req, message: `فیلد الزامی ${req} موجود نیست.` });
      }
    }
    return {
      detected_type: 'ScenarioScript',
      valid: issues.every((i) => i.level !== 'error'),
      issues,
      normalized_json: obj,
    };
  }

  return {
    detected_type: 'Unknown',
    valid: false,
    issues: [
      {
        level: 'error',
        field: '$',
        message: 'ساختار JSON با هیچ‌یک از مدل‌های رسمی TEAM ASSISTANTS مطابقت ندارد.',
      },
    ],
    normalized_json: obj,
  };
}

export interface UploadedClientFile {
  name: string;
  mimeType: string;
  size: number;
  encoding: 'base64' | 'text';
  content: string;
}

export interface GroundingCitation {
  title: string;
  uri: string;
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
}

export interface CompetitorProfile {
  name: string;
  source: 'client_provided' | 'auto_discovered';
  instagram_handle: string;
  youtube_channel: string;
  positioning_summary: string;
  differentiation_opportunity: string;
}

export interface ClientIntakeSynthesis {
  client_brand_name: string;
  files_summary: string;
  client_goals_aligned: string;
  populated_brand_frame: BrandFrame;
  competitors: CompetitorProfile[];
  social_audits: SocialChannelAudit[];
  initial_data_packet: HandoffPacket<UnifiedSocialBatch>;
  citations: GroundingCitation[];
  youtube_live_feeds: Array<{
    channel: string;
    channel_title: string;
    recent_videos: Array<{ title: string; published: string; link: string }>;
  }>;
}

