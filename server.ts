import express from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel, Type, type Part, type Schema } from '@google/genai';
import {
  validateBrandFrame,
  validateScenarioPacing,
  validateWordCountCompliance,
  type BrandFrame,
  type CompetitorProfile,
  type ContentPackage,
  type GroundingCitation,
  type HandoffPacket,
  type MarketIntelligenceBrief,
  type PipelineStage,
  type ScenarioScript,
  type SocialChannelAudit,
  type SocialDataPacket,
  type UnifiedSocialBatch,
  type UploadedClientFile,
} from './src/models/canonicalSchemas.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

type TargetStage = 'stage1_market' | 'stage2_content' | 'stage3_scenario';
type RequestedThinking = 'LOW' | 'MEDIUM' | 'HIGH';

const ACTIVE_MODEL = 'gemini-4-hydrogen';

const MARKET_BRIEF_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    executive_angle_summary: { type: Type.STRING },
    top_3_pain_points: { type: Type.ARRAY, items: { type: Type.STRING } },
    recommended_hooks: { type: Type.ARRAY, items: { type: Type.STRING } },
    key_proof_points: { type: Type.ARRAY, items: { type: Type.STRING } },
    handoff_notes_for_content_creator: { type: Type.STRING },
  },
  required: [
    'executive_angle_summary',
    'top_3_pain_points',
    'recommended_hooks',
    'key_proof_points',
    'handoff_notes_for_content_creator',
  ],
};

const CONTENT_PACKAGE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    opening_hook_options: { type: Type.ARRAY, items: { type: Type.STRING } },
    primary_written_asset: { type: Type.STRING },
    spoken_narrative_beats: { type: Type.ARRAY, items: { type: Type.STRING } },
    cta_options: { type: Type.ARRAY, items: { type: Type.STRING } },
    handoff_notes_for_scenario_writer: { type: Type.STRING },
  },
  required: [
    'opening_hook_options',
    'primary_written_asset',
    'spoken_narrative_beats',
    'cta_options',
    'handoff_notes_for_scenario_writer',
  ],
};

const SCENARIO_SCRIPT_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING },
    target_platform: { type: Type.STRING },
    total_duration_sec: { type: Type.INTEGER },
    scenes: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          scene_number: { type: Type.INTEGER },
          timecode: { type: Type.STRING },
          visual_direction: { type: Type.STRING },
          spoken_dialogue: { type: Type.STRING },
          on_screen_text: { type: Type.STRING },
          audio_pacing_cues: { type: Type.STRING },
        },
        required: [
          'scene_number',
          'timecode',
          'visual_direction',
          'spoken_dialogue',
          'on_screen_text',
          'audio_pacing_cues',
        ],
      },
    },
    production_checklist: { type: Type.ARRAY, items: { type: Type.STRING } },
  },
  required: ['title', 'target_platform', 'total_duration_sec', 'scenes', 'production_checklist'],
};

const INTAKE_SYNTHESIS_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    client_brand_name: { type: Type.STRING },
    files_summary: { type: Type.STRING },
    client_goals_aligned: { type: Type.STRING },
    populated_brand_frame: {
      type: Type.OBJECT,
      properties: {
        COMPANY_NICHE: { type: Type.STRING },
        TARGET_AUDIENCE: { type: Type.STRING },
        BRAND_VOICE: { type: Type.STRING },
        BRAND_COLORS: { type: Type.STRING },
        TARGET_FORMAT: { type: Type.STRING },
        VIDEO_FORMAT: { type: Type.STRING },
        VIDEO_DURATION_SEC: { type: Type.INTEGER },
      },
      required: [
        'COMPANY_NICHE',
        'TARGET_AUDIENCE',
        'BRAND_VOICE',
        'BRAND_COLORS',
        'TARGET_FORMAT',
        'VIDEO_FORMAT',
        'VIDEO_DURATION_SEC',
      ],
    },
    competitors: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          source: { type: Type.STRING },
          instagram_handle: { type: Type.STRING },
          youtube_channel: { type: Type.STRING },
          positioning_summary: { type: Type.STRING },
          differentiation_opportunity: { type: Type.STRING },
        },
        required: [
          'name',
          'source',
          'instagram_handle',
          'youtube_channel',
          'positioning_summary',
          'differentiation_opportunity',
        ],
      },
    },
    social_audits: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          entity_name: { type: Type.STRING },
          role: { type: Type.STRING },
          instagram_handle: { type: Type.STRING },
          youtube_channel: { type: Type.STRING },
          verification_sources: { type: Type.ARRAY, items: { type: Type.STRING } },
          instagram_findings: { type: Type.STRING },
          youtube_findings: { type: Type.STRING },
          key_content_themes: { type: Type.ARRAY, items: { type: Type.STRING } },
          audience_hooks_observed: { type: Type.ARRAY, items: { type: Type.STRING } },
          gaps_and_opportunities: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: [
          'entity_name',
          'role',
          'instagram_handle',
          'youtube_channel',
          'verification_sources',
          'instagram_findings',
          'youtube_findings',
          'key_content_themes',
          'audience_hooks_observed',
          'gaps_and_opportunities',
        ],
      },
    },
    extracted_signals: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          source_platform: { type: Type.STRING },
          source_identifier: { type: Type.STRING },
          title: { type: Type.STRING },
          items: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                author: { type: Type.STRING },
                text: { type: Type.STRING },
                like_count: { type: Type.INTEGER },
              },
              required: ['author', 'text', 'like_count'],
            },
          },
        },
        required: ['source_platform', 'source_identifier', 'title', 'items'],
      },
    },
  },
  required: [
    'client_brand_name',
    'files_summary',
    'client_goals_aligned',
    'populated_brand_frame',
    'competitors',
    'social_audits',
    'extracted_signals',
  ],
};

function mapThinkingLevel(level: RequestedThinking | undefined): ThinkingLevel {
  if (level === 'HIGH') return ThinkingLevel.HIGH;
  if (level === 'MEDIUM') return ThinkingLevel.MEDIUM;
  return ThinkingLevel.LOW;
}

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY || process.env.API_KEY;
  if (!apiKey) {
    throw new Error(
      'کلید GEMINI_API_KEY در تنظیمات Secrets سرور ثبت نشده است. لطفاً از پنل Settings > Secrets در AI Studio متغیر GEMINI_API_KEY را اضافه یا انتخاب کنید.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

interface YoutubeFeedResult {
  channel: string;
  channel_title: string;
  recent_videos: Array<{ title: string; published: string; link: string }>;
}

function extractSafeYoutubeTargets(rawInputs: string[]): string[] {
  const targets = new Set<string>();
  for (const raw of rawInputs) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const ytMatches = trimmed.match(
      /(?:https?:\/\/(?:www\.|m\.)?(?:youtube\.com|youtu\.be)\/[^\s,]+|@[a-zA-Z0-9._-]{2,}|UC[a-zA-Z0-9_-]{22})/g
    );
    if (ytMatches) {
      for (const m of ytMatches) {
        targets.add(m.replace(/[),.;]+$/, ''));
      }
    } else if (/^[a-zA-Z0-9._-]{3,50}$/.test(trimmed)) {
      targets.add(`@${trimmed}`);
    }
  }
  return Array.from(targets).slice(0, 6);
}

async function fetchPublicYoutubeFeed(target: string): Promise<YoutubeFeedResult | null> {
  try {
    let channelId: string | null = null;

    if (/^UC[a-zA-Z0-9_-]{22}$/.test(target)) {
      channelId = target;
    } else {
      let pageUrl = '';
      if (target.startsWith('@')) {
        pageUrl = `https://www.youtube.com/${encodeURIComponent(target)}`;
      } else if (target.startsWith('http://') || target.startsWith('https://')) {
        const parsed = new URL(target);
        const host = parsed.hostname.toLowerCase();
        if (
          host !== 'youtube.com' &&
          host !== 'www.youtube.com' &&
          host !== 'm.youtube.com' &&
          host !== 'youtu.be'
        ) {
          return null;
        }
        const ucMatch = parsed.pathname.match(/\/channel\/(UC[a-zA-Z0-9_-]{22})/);
        if (ucMatch) {
          channelId = ucMatch[1];
        } else {
          pageUrl = parsed.toString();
        }
      }

      if (!channelId && pageUrl) {
        const htmlResp = await fetch(pageUrl, {
          headers: { 'User-Agent': 'Mozilla/5.0 (compatible; TeamAssistantsBot/1.0)' },
          signal: AbortSignal.timeout(6000),
        });
        if (htmlResp.ok) {
          const html = await htmlResp.text();
          const idMatch =
            html.match(/"externalId":"(UC[a-zA-Z0-9_-]{22})"/) ||
            html.match(/"channelId":"(UC[a-zA-Z0-9_-]{22})"/) ||
            html.match(/channel_id=(UC[a-zA-Z0-9_-]{22})/);
          if (idMatch) channelId = idMatch[1];
        }
      }
    }

    if (!channelId) return null;

    const rssResp = await fetch(
      `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channelId)}`,
      { signal: AbortSignal.timeout(6000) }
    );
    if (!rssResp.ok) return null;
    const xml = await rssResp.text();

    const feedTitleMatch = xml.match(/<title>([^<]+)<\/title>/);
    const channelTitle = feedTitleMatch ? decodeXmlEntities(feedTitleMatch[1]) : target;

    const entries = [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].slice(0, 5);
    const recentVideos = entries.map((m) => {
      const block = m[1];
      const title = decodeXmlEntities((block.match(/<title>([^<]+)<\/title>/) || [])[1] || '');
      const published = (block.match(/<published>([^<]+)<\/published>/) || [])[1] || '';
      const link = (block.match(/<link[^>]+href="([^"]+)"/) || [])[1] || '';
      return { title, published, link };
    });

    return {
      channel: target,
      channel_title: channelTitle,
      recent_videos: recentVideos,
    };
  } catch {
    return null;
  }
}

function buildFileParts(files: UploadedClientFile[]): Part[] {
  const parts: Part[] = [];
  const allowedInlineMimes = new Set([
    'application/pdf',
    'image/png',
    'image/jpeg',
    'image/webp',
  ]);

  for (const file of files.slice(0, 8)) {
    if (file.encoding === 'base64' && allowedInlineMimes.has(file.mimeType)) {
      parts.push({ text: `[فایل ضمیمه مشتری: ${file.name} (${file.mimeType})]` });
      parts.push({
        inlineData: {
          mimeType: file.mimeType,
          data: file.content,
        },
      });
    } else if (file.encoding === 'text') {
      const snippet = file.content.slice(0, 35000);
      parts.push({
        text: `--- CLIENT FILE: ${file.name} ---\n${snippet}\n--- END FILE ---`,
      });
    }
  }
  return parts;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      active_model: ACTIVE_MODEL,
      has_gemini_key: Boolean(process.env.GEMINI_API_KEY || process.env.API_KEY),
    });
  });

  // Load curated real HUNA files from workspace assets as a one-click intake demo
  app.get('/api/samples/huna-files', async (_req, res) => {
    try {
      const publicAssetDir = path.join(__dirname, 'public', 'assets', 'aistudio');
      const distAssetDir = path.join(__dirname, 'dist', 'assets', 'aistudio');
      let assetDir = publicAssetDir;
      try {
        await fs.access(publicAssetDir);
      } catch {
        assetDir = distAssetDir;
      }
      const candidates: Array<{ file: string; label: string; mime: string; encoding: 'text' | 'base64' }> = [
        {
          file: 'Human_Sea_Dialogue_Collection_Brief_1788828634038_54229471.pdf',
          label: 'Human-Sea_Dialogue_Collection_Brief.pdf',
          mime: 'application/pdf',
          encoding: 'base64',
        },
        {
          file: 'huna_studies_look01_humans_of_the_sea_3c6dc9ac.pdf',
          label: 'huna_studies_look01_humans_of_the_sea.pdf',
          mime: 'application/pdf',
          encoding: 'base64',
        },
      ];

      const loaded: UploadedClientFile[] = [];
      for (const item of candidates) {
        const fullPath = path.join(assetDir, item.file);
        try {
          const buf = await fs.readFile(fullPath);
          loaded.push({
            name: item.label,
            mimeType: item.mime,
            size: buf.byteLength,
            encoding: item.encoding,
            content: item.encoding === 'base64' ? buf.toString('base64') : buf.toString('utf-8'),
          });
        } catch {
          // skip if missing
        }
      }

      res.json({
        ok: true,
        files: loaded,
        suggested_brand_name: 'HUNA (hunaconcept.com)',
        suggested_instagram: '@huna.concept',
        suggested_youtube: '',
        suggested_goals:
          'معرفی اپیزود اول کالکشن Silent Dialogue (لوک آدم‌وشان دریا با چاپ دستی لینوکات روی لینن و ارگانزا)، حفظ لحن لوکس خاموش (Quiet Luxury) و جذب ۵۰ سرنخ سفارش اختصاصی.',
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'خطا در خواندن فایل‌های نمونه',
      });
    }
  });

  // Core Client Intake + Competitor Discovery + Instagram & YouTube Audit + Contract Auto-Fill
  app.post('/api/intake/process', async (req, res) => {
    try {
      const body = req.body as {
        client_brand_name?: string;
        client_goals?: string;
        client_instagram?: string;
        client_youtube?: string;
        competitors_text?: string;
        auto_discover_competitors?: boolean;
        files?: UploadedClientFile[];
      };

      const files = Array.isArray(body.files) ? body.files : [];
      const clientGoals = (body.client_goals || '').trim();
      const brandName = (body.client_brand_name || '').trim();
      const clientIg = (body.client_instagram || '').trim();
      const clientYt = (body.client_youtube || '').trim();
      const competitorsText = (body.competitors_text || '').trim();
      const autoDiscover = body.auto_discover_competitors ?? !competitorsText;

      if (files.length === 0 && !clientGoals && !brandName) {
        res.status(400).json({
          ok: false,
          error: 'حداقل یک فایل مشتری، نام برند یا شرح خواسته‌های مشتری را وارد کنید.',
        });
        return;
      }

      const ai = getAiClient();
      const started = Date.now();

      // Step 1: Deterministic YouTube Public Feed / RSS Lookup (0 LLM tokens)
      const ytTargets = extractSafeYoutubeTargets([clientYt, competitorsText]);
      const ytFeedsRaw = await Promise.all(ytTargets.map((t) => fetchPublicYoutubeFeed(t)));
      const youtubeLiveFeeds = ytFeedsRaw.filter((x): x is YoutubeFeedResult => x !== null);

      // Step 2: Google Search Grounding for Client + Competitor Discovery & Instagram/YouTube Audit
      const fileParts = buildFileParts(files);
      const discoveryPrompt = `
You are performing a real, grounded market intake, competitor discovery, and social channel audit.
CLIENT BRAND NAME: ${brandName || 'Extract from uploaded files'}
CLIENT GOALS & REQUESTS: ${clientGoals || 'Analyze client files and infer primary commercial/content goals'}
CLIENT INSTAGRAM: ${clientIg || 'Not provided (check if mentioned in files or search)'}
CLIENT YOUTUBE: ${clientYt || 'Not provided (check if mentioned in files or search)'}
CLIENT-PROVIDED COMPETITORS: ${competitorsText || 'NONE PROVIDED — YOU MUST DISCOVER 3-5 REAL SIMILAR BRANDS / COMPETITORS via Google Search'}
AUTO-DISCOVER COMPETITORS: ${autoDiscover ? 'YES' : 'NO'}

LIVE YOUTUBE RSS FEEDS ALREADY FETCHED (Verified Real Data):
${youtubeLiveFeeds.length > 0 ? JSON.stringify(youtubeLiveFeeds, null, 2) : 'No direct YouTube RSS resolved yet; inspect via Google Search if channel/handle exists.'}

TASKS:
1. Read all uploaded client files thoroughly (brand DNA, materials, niche, audience, constraints).
2. Inspect the client's Instagram and YouTube presence using Google Search (site:instagram.com, site:youtube.com, official website/press). Note clearly what is verified publicly vs. what private analytics require exported Insights.
3. ${
        competitorsText
          ? 'Verify and audit each competitor provided by the client on Instagram and YouTube via Google Search (and find 1-2 extra adjacent lookalikes if helpful).'
          : 'Discover 3 to 5 real, active competitors or lookalike brands in this exact niche/positioning using Google Search, and inspect their Instagram & YouTube handles, positioning, content formats, and hooks.'
      }
4. NEVER fabricate follower counts or hidden metrics; state concrete observed themes, positioning, formats, and real handles/URLs grounded in your search results and uploaded files.
`;

      const groundedResponse = await ai.models.generateContent({
        model: ACTIVE_MODEL,
        contents: { parts: [...fileParts, { text: discoveryPrompt }] },
        config: {
          tools: [{ googleSearch: {} }],
          thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
        },
      });

      const groundedText = groundedResponse.text || '';
      const rawChunks =
        groundedResponse.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
      const citationsMap = new Map<string, GroundingCitation>();
      for (const ch of rawChunks) {
        const uri = ch.web?.uri;
        const title = ch.web?.title || uri || 'Source';
        if (uri && !citationsMap.has(uri)) {
          citationsMap.set(uri, { title, uri });
        }
      }
      const citations = Array.from(citationsMap.values()).slice(0, 15);

      // Step 3: Populate Canonical System Contracts via strict responseSchema
      const synthesisPrompt = `
Based ONLY on the client's uploaded files, client goals, live YouTube feeds, and the grounded Instagram/YouTube/Competitor research below, populate ALL canonical TEAM ASSISTANTS system contracts in Persian (keep technical handles, hex colors, and field codes accurate).

CLIENT BRAND INPUT: ${brandName || 'Infer from files'}
CLIENT GOALS: ${clientGoals || 'Infer from files'}
GROUNDED RESEARCH & FILE AUDIT:
${groundedText}

STRICT RULES:
1. populated_brand_frame: Fill all 7 required Brand Frame keys precisely for this client (VIDEO_DURATION_SEC must be a positive integer like 30 or 45; BRAND_COLORS should list exact hex codes if present in files or recommended palette).
2. competitors: Include every competitor (source="client_provided" if user gave it, or "auto_discovered" if found via search).
3. social_audits: Include 1 entry with role="client" for the client's own Instagram/YouTube audit, plus entries with role="competitor" for each audited competitor. In verification_sources list exact channels used (e.g., "Google Search Grounding", "YouTube RSS Feed", "Client Uploaded File").
4. extracted_signals: Package concrete pain points, customer questions, competitor hooks, and brand differentiators as structured SocialDataPacket items ready for Stage 0 -> Stage 1.
`;

      const structuredResponse = await ai.models.generateContent({
        model: ACTIVE_MODEL,
        contents: { parts: [...fileParts, { text: synthesisPrompt }] },
        config: {
          systemInstruction:
            'You are the TEAM ASSISTANTS Intake & Data Architect. Populate exact canonical schemas in clean Persian with zero fabrication.',
          responseMimeType: 'application/json',
          responseSchema: INTAKE_SYNTHESIS_SCHEMA,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      const structuredRaw = structuredResponse.text?.trim();
      if (!structuredRaw) {
        res.status(502).json({ ok: false, error: 'پاسخ ساختاریافته از مدل دریافت نشد.' });
        return;
      }

      const parsed = JSON.parse(structuredRaw) as {
        client_brand_name: string;
        files_summary: string;
        client_goals_aligned: string;
        populated_brand_frame: BrandFrame;
        competitors: CompetitorProfile[];
        social_audits: SocialChannelAudit[];
        extracted_signals: Array<{
          source_platform: string;
          source_identifier: string;
          title: string;
          items: Array<{ author: string; text: string; like_count: number }>;
        }>;
      };

      const nowIso = new Date().toISOString();
      const packets: SocialDataPacket[] = parsed.extracted_signals.map((sig, sIdx) => ({
        source_platform: sig.source_platform,
        source_identifier: sig.source_identifier,
        title: sig.title,
        collected_at_utc: nowIso,
        view_count: null,
        like_count: null,
        comment_count: sig.items.length,
        items: sig.items.map((it, iIdx) => ({
          item_id: `sig_${sIdx + 1}_${iIdx + 1}`,
          author: it.author,
          text: it.text,
          like_count: Number(it.like_count) || 0,
          published_at: nowIso,
          source: sig.source_platform,
        })),
      }));

      const totalItems = packets.reduce((acc, p) => acc + p.items.length, 0);
      const batch: UnifiedSocialBatch = {
        batch_id: `batch_intake_${Date.now()}`,
        created_at_utc: nowIso,
        total_sources: packets.length,
        total_items: totalItems,
        packets,
      };

      const handoffPacket: HandoffPacket<UnifiedSocialBatch> = {
        handoff_id: `ho_${Date.now().toString(36)}`,
        stage: '01_data_to_market',
        timestamp_utc: nowIso,
        sender: 'client_intake_engine',
        recipient: 'market_analyzer',
        status: 'needs_review',
        leader_notes: `پر شده از ${files.length} فایل مشتری + ${parsed.competitors.length} رقیب و بررسی اینستاگرام/یوتیوب (GOV-01)`,
        summary_markdown: `## خلاصه پرونده مشتری: ${parsed.client_brand_name}\n${parsed.files_summary}\n\n- **تعداد رقبا:** ${parsed.competitors.length}\n- **تعداد سیگنال‌های استخراج‌شده:** ${totalItems}`,
        structured_data: batch,
      };

      const elapsedMs = Date.now() - started;

      res.json({
        ok: true,
        elapsed_ms: elapsedMs,
        usage: {
          discovery_tokens: groundedResponse.usageMetadata?.totalTokenCount ?? 0,
          synthesis_tokens: structuredResponse.usageMetadata?.totalTokenCount ?? 0,
        },
        synthesis: {
          client_brand_name: parsed.client_brand_name,
          files_summary: parsed.files_summary,
          client_goals_aligned: parsed.client_goals_aligned,
          populated_brand_frame: parsed.populated_brand_frame,
          competitors: parsed.competitors,
          social_audits: parsed.social_audits,
          initial_data_packet: handoffPacket,
          citations,
          youtube_live_feeds: youtubeLiveFeeds,
        },
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'خطا در تحلیل فایل‌ها و بررسی صفحات اجتماعی',
      });
    }
  });

  // Single-call Specialist Stage Runner (runs directly from Intake / Approved Previous Stage)
  app.post('/api/models/run-stage', async (req, res) => {
    try {
      const body = req.body as {
        stage?: TargetStage;
        thinking_level?: RequestedThinking;
        campaign_goal?: string;
        brand_frame?: Partial<BrandFrame>;
        stage_context?: unknown;
      };

      const stage = body.stage;
      if (stage !== 'stage1_market' && stage !== 'stage2_content' && stage !== 'stage3_scenario') {
        res.status(400).json({ ok: false, error: 'مرحله انتخابی نامعتبر است.' });
        return;
      }

      const brandAudit = validateBrandFrame(body.brand_frame ?? {});
      if (!brandAudit.ready) {
        res.status(422).json({
          ok: false,
          gate_blocked: true,
          error: `گیت پیش‌پرواز مسدود است (Brand Frame ${brandAudit.filled_count}/${brandAudit.total_required}). ابتدا فایل‌های مشتری را پردازش یا ۷ فیلد برند را تکمیل کنید.`,
          brand_audit: brandAudit,
        });
        return;
      }

      if (!body.stage_context) {
        res.status(400).json({
          ok: false,
          error: 'ابتدا مرحله دریافت فایل مشتری و بررسی رقبا را اجرا کنید تا داده ورودی تولید شود.',
        });
        return;
      }

      const bf = body.brand_frame as BrandFrame;
      const serializedContext =
        typeof body.stage_context === 'string'
          ? body.stage_context
          : JSON.stringify(body.stage_context, null, 2);

      const ai = getAiClient();
      const thinkingLevel = mapThinkingLevel(body.thinking_level);

      let systemInstruction = '';
      let prompt = '';
      let responseSchema: Schema = MARKET_BRIEF_SCHEMA;
      let handoffStage: PipelineStage = '02_market_to_content';
      let sender = 'market_analyzer';
      let recipient = 'content_creator';

      if (stage === 'stage1_market') {
        systemInstruction =
          'You are Specialist #1 (Market Analyzer). Turn the client intake dossier, competitor audit, and Brand Frame into a precise MarketIntelligenceBrief in Persian. ' +
          'STRICT RULES: 1) Zero Fabrication—base claims strictly on the intake & competitor audit data. ' +
          '2) Extract concrete audience pain points. 3) Provide 3 distinct entry hooks (curiosity, problem-solution, contrarian).';
        prompt = `Company Niche: ${bf.COMPANY_NICHE}\nTarget Audience: ${bf.TARGET_AUDIENCE}\nCampaign Goal: ${
          body.campaign_goal || 'اجرای کمپین معرفی برند و جذب مشتری'
        }\n\nGrounded Client & Competitor Context:\n${serializedContext}`;
        responseSchema = MARKET_BRIEF_SCHEMA;
        handoffStage = '02_market_to_content';
        sender = 'market_analyzer';
        recipient = 'content_creator';
      } else if (stage === 'stage2_content') {
        systemInstruction =
          'You are Specialist #2 (Content Creator). Transform the Market Brief into a publication-ready ContentPackage in Persian obeying BRAND_VOICE and TARGET_FORMAT. ' +
          'Zero AI clichés or yellow hype; calibrate primary_written_asset strictly to the target duration.';
        prompt = `Brand Voice: ${bf.BRAND_VOICE}\nTarget Format: ${bf.TARGET_FORMAT}\nTarget Video Duration: ${bf.VIDEO_DURATION_SEC} seconds\n\nApproved Market Brief:\n${serializedContext}`;
        responseSchema = CONTENT_PACKAGE_SCHEMA;
        handoffStage = '03_content_to_scenario';
        sender = 'content_creator';
        recipient = 'scenario_writer';
      } else {
        systemInstruction =
          'You are Specialist #3 (Scenario Writer). Convert the Content Package into a scene-by-scene ScenarioScript in Persian. ' +
          'Scene 1 (0:00-0:03) MUST open with a strong visual hook, spoken dialogue must match 130-150 WPM, and visuals must honor BRAND_COLORS.';
        prompt = `Target Video Format: ${bf.VIDEO_FORMAT}\nTarget Duration Seconds: ${bf.VIDEO_DURATION_SEC}\nBrand Colors: ${bf.BRAND_COLORS}\n\nApproved Content Package:\n${serializedContext}`;
        responseSchema = SCENARIO_SCRIPT_SCHEMA;
        handoffStage = '04_final_scenario';
        sender = 'scenario_writer';
        recipient = 'ceo_leader';
      }

      const started = Date.now();
      const response = await ai.models.generateContent({
        model: ACTIVE_MODEL,
        contents: prompt,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema,
          thinkingConfig: { thinkingLevel },
        },
      });
      const elapsedMs = Date.now() - started;

      const text = response.text?.trim();
      if (!text) {
        res.status(502).json({ ok: false, error: 'مدل پاسخ متنی خالی برگرداند.' });
        return;
      }

      const structured = JSON.parse(text) as
        | MarketIntelligenceBrief
        | ContentPackage
        | ScenarioScript;

      let deterministicAudit: Record<string, unknown> | null = null;
      if (stage === 'stage2_content') {
        const pkg = structured as ContentPackage;
        const wcAudit = validateWordCountCompliance(
          pkg.primary_written_asset || '',
          bf.TARGET_FORMAT,
          Number(bf.VIDEO_DURATION_SEC)
        );
        pkg.word_count_audit = wcAudit;
        deterministicAudit = { type: 'word_count_audit', ...wcAudit };
      } else if (stage === 'stage3_scenario') {
        const script = structured as ScenarioScript;
        const pacing = validateScenarioPacing(script);
        script.pacing_audit = pacing;
        deterministicAudit = { type: 'pacing_audit', ...pacing };
      }

      const handoffPacket = {
        handoff_id: `ho_${Date.now().toString(36)}`,
        stage: handoffStage,
        timestamp_utc: new Date().toISOString(),
        sender,
        recipient,
        status: 'needs_review' as const,
        leader_notes: 'Generated directly from client intake & approved chain (GOV-01 enforced).',
        summary_markdown: `## ${handoffStage} (${ACTIVE_MODEL})\nGenerated in ${elapsedMs}ms · Status: \`needs_review\``,
        structured_data: structured,
      };

      res.json({
        ok: true,
        model: ACTIVE_MODEL,
        thinking_level: body.thinking_level || 'LOW',
        elapsed_ms: elapsedMs,
        usage: response.usageMetadata ?? null,
        deterministic_audit: deterministicAudit,
        handoff_packet: handoffPacket,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'خطای ناشناخته در فراخوانی مدل';
      res.status(500).json({ ok: false, error: message });
    }
  });

  const distDir = path.join(__dirname, 'dist');
  const isProd = process.env.NODE_ENV === 'production' || Boolean(process.env.K_SERVICE);

  let usedVite = false;
  if (!isProd) {
    try {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: 'spa',
      });
      app.use(vite.middlewares);
      usedVite = true;
    } catch {
      usedVite = false;
    }
  }

  if (!usedVite) {
    app.use(express.static(distDir));
    app.use((req, res, next) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ ok: false, error: 'Endpoint not found' });
        return;
      }
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        next();
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`TEAM ASSISTANTS Model Core server running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
