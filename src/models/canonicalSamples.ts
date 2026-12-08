import type { BrandFrame, TenantKey } from './canonicalSchemas';

export const HUNA_BRAND_FRAME: BrandFrame = {
  COMPANY_NICHE: 'طراحی مد و پوشاک هنری دست‌ساز — Wearable Art / Slow Fashion برند HUNA (hunaconcept.com)',
  TARGET_AUDIENCE: 'زنان خلاق، هنرمند، معمار، کارآفرین و علاقه‌مند به هنر پوشیدنی، اصالت و کیفیت دست‌ساز',
  BRAND_VOICE:
    'TONE: لوکس خاموش (Quiet Luxury)، مینیمال، شاعرانه اما روان و محترمانه | DO USE: اصالت، هنر پوشیدنی، فرم‌های معماری، بافت‌های طبیعی | NEVER USE: کلمات قلمبه‌سلمبه، اغراق تبلیغاتی زرد',
  BRAND_COLORS: 'Bone White (#F5F3EF), Charcoal (#1A1A1A), Ocean Mist Blue (#6E8FA3)',
  TARGET_FORMAT:
    'CHANNEL: Instagram Reels + Caption (کالکشن Silent Dialogue) | STRUCTURE: هوک آغازین (حداکثر ۱۲ کلمه) + متن ریلز (۷۵ تا ۹۰ کلمه) + کپشن مینیمال (۴۰ تا ۶۰ کلمه) + CTA ملایم (حداکثر ۱۰ کلمه)',
  VIDEO_FORMAT: 'Instagram Reels (9:16 vertical)',
  VIDEO_DURATION_SEC: 30,
};

export const PARENT_BRAND_FRAME: BrandFrame = {
  COMPANY_NICHE: '',
  TARGET_AUDIENCE: '',
  BRAND_VOICE: '',
  BRAND_COLORS: '',
  TARGET_FORMAT: '',
  VIDEO_FORMAT: '',
  VIDEO_DURATION_SEC: '',
};

export const SAMPLE_TENANTS: Record<
  TenantKey,
  {
    tenant_key: TenantKey;
    label: string;
    drive_folder_id: string;
    control_sheet: string;
    brand_frame: BrandFrame;
  }
> = {
  huna: {
    tenant_key: 'huna',
    label: 'HUNA AI Assistants (زیرمجموعه ۱ — فعال)',
    drive_folder_id: '1cg82goN6YPuDoad7_GnvVyox0WeZmBoa',
    control_sheet: 'HUNA - Operations & Brand Control',
    brand_frame: HUNA_BRAND_FRAME,
  },
  parent: {
    tenant_key: 'parent',
    label: 'TEAM ASSISTANTS (پلتفرم مادر — Brand-Agnostic 0/7)',
    drive_folder_id: '1aDBigpEpz2ZTbw7WxVkyWAveW0M1JYae',
    control_sheet: 'CEO Executive Report - Team Assistance Operations',
    brand_frame: PARENT_BRAND_FRAME,
  },
};

export const HUNA_REAL_MARKET_CORPUS_JSON = JSON.stringify(
  {
    batch_id: 'huna_launch_corpus_tr001_007',
    created_at_utc: '2026-12-03T10:00:00Z',
    total_sources: 3,
    total_items: 5,
    packets: [
      {
        source_platform: 'huna_crm_dm',
        source_identifier: 'CRM-001_CRM-002',
        title: 'HUNA Direct Customer Inquiries (Instagram DM & WhatsApp)',
        collected_at_utc: '2026-11-21T14:00:00Z',
        view_count: null,
        like_count: null,
        comment_count: 2,
        items: [
          {
            item_id: 'CRM-001',
            author: 'مشتری نمونه ۱ (Instagram DM)',
            text: 'استعلام قیمت و زمان تحویل لوک The Soul’s Aquarium با چاپ اختصاصی؛ علاقه‌مند به رنگ آبی یخی و ارسال جدول سایزبندی.',
            like_count: 1,
            published_at: '2026-11-21T14:00:00Z',
          },
          {
            item_id: 'CRM-002',
            author: 'مشتری نمونه ۲ (WhatsApp)',
            text: 'مشاوره ست عروس دریایی (کت ارگانزا + دامن دولایه مدادی)؛ درخواست زمان‌بندی پرو اول و تایید نهایی قد دامن زیرین.',
            like_count: 1,
            published_at: '2026-11-21T15:30:00Z',
          },
        ],
      },
      {
        source_platform: 'fashion_press_signals',
        source_identifier: 'TR-001_TR-005',
        title: 'Spring/Summer 2027 Sheer Craftsmanship & Quiet Luxury Signals',
        collected_at_utc: '2026-11-22T08:00:00Z',
        view_count: null,
        like_count: null,
        comment_count: 2,
        items: [
          {
            item_id: 'TR-002',
            author: 'Customer_Question (Direct Message)',
            text: 'پرسش پرتکرار مخاطبان درباره تفاوت نسخه‌های چاپ دستی لینوکات و امکان تغییر طرح روی هر لباس HUNA.',
            like_count: 5,
            published_at: '2026-11-21T11:00:00Z',
          },
          {
            item_id: 'TR-005',
            author: 'Who What Wear Luxury Report 2026',
            text: 'عبور مخاطبان لوکس از خریدهای تکراری به سمت اصالت شخصی، قطعات تک، امضای چاپ دستی و کارت اصالت.',
            like_count: 5,
            published_at: '2026-11-22T08:00:00Z',
          },
        ],
      },
      {
        source_platform: 'huna_mythology_research',
        source_identifier: 'Look01_Humans_of_the_Sea',
        title: 'HUNA Studies — Look 01: آدم‌وشانِ دریا (خلیج فارس و لینن + لینوکات)',
        collected_at_utc: '2026-11-25T10:00:00Z',
        view_count: null,
        like_count: null,
        comment_count: 1,
        items: [
          {
            item_id: 'STUDY-01',
            author: 'HUNA Archival Research',
            text: 'فاصله از کلیشه پری دریایی دیزنی؛ الهام از آدم‌وشان دریا (بنات‌الماء و عجایب‌المخلوقات قزوینی) با خطوط سیال لینوکات (۱۰ تا ۲۰٪ سطح لباس) روی بافت خام و مات لینن در نور طبیعی.',
            like_count: 5,
            published_at: '2026-11-25T10:00:00Z',
          },
        ],
      },
    ],
  },
  null,
  2
);

export const VALIDATOR_PRESETS: Array<{
  id: string;
  label: string;
  description: string;
  payload: string;
}> = [
  {
    id: 'huna-batch',
    label: 'دسته واقعی HUNA (TR + CRM + Look 01)',
    description: 'داده واقعی استخراج‌شده از اسناد HUNA و بریف آدم‌وشان دریا بدون داده تستی',
    payload: HUNA_REAL_MARKET_CORPUS_JSON,
  },
  {
    id: 'canonical-handoff',
    label: '01_data_to_market.json (استاندارد فعلی)',
    description: 'خروجی واقعی دست‌به‌دست موجود در فایل‌های پروژه با شناسه ho_1795647759',
    payload: JSON.stringify(
      {
        handoff_id: 'ho_1795647759',
        stage: '01_data_to_market',
        timestamp_utc: '2026-11-25T23:02:39.322404+00:00',
        sender: 'ingestion_bus',
        recipient: 'market_analyzer',
        status: 'needs_review',
        leader_notes: 'Initial two-source data packet ready for review and routing.',
        summary_markdown:
          '### Unified Social Data Batch (`batch_1795647127`)\n- **Total Sources:** 1\n- **Total Normalized Items:** 1',
        structured_data: {
          batch_id: 'batch_1795647127',
          created_at_utc: '2026-11-25T22:52:07.730857+00:00',
          total_sources: 1,
          total_items: 1,
          packets: [],
        },
      },
      null,
      2
    ),
  },
  {
    id: 'drifted-legacy',
    label: 'نمونه دچار تداخل اسکیما (GAP-01 Test)',
    description: 'نمونه خروجی قدیمی ۵-سلولی و نوت‌بوک با timestamp، status="rejected" و نام مرحله قدیمی برای تست اصلاح خودکار',
    payload: JSON.stringify(
      {
        stage: '04_scenario_production',
        sender: 'scenario_writer',
        recipient: 'ceo_leader',
        timestamp: '2026-11-30T12:00:00Z',
        status: 'rejected',
        summary_markdown: '## Draft Script',
        structured_data: {
          title: 'HUNA Look 01',
        },
      },
      null,
      2
    ),
  },
];
