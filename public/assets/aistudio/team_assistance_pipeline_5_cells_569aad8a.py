# -*- coding: utf-8 -*-
"""
Team Assistance — Complete 5-Cell Multi-Agent Pipeline (Colab Edition)
=====================================================================
Modular 5-cell workflow designed for minimal token consumption, strict
human-in-the-loop checkpoints, and persistent Google Drive handoffs:

  - CELL 1 (0 Tokens): Dependencies, Drive mount, folders & Pydantic schemas.
  - CELL 2 (0 Tokens): YouTube (Option A) & CSV/JSON (Option B) connectors.
  - CELL 3 (0 Tokens): Handoff Bus & batch collection (`01_data_to_market`).
  - CELL 4 (Controlled Tokens): Specialist #1 — Market Analyzer
    (`01_data_to_market` -> `02_market_to_content`).
  - CELL 5 (Controlled Tokens): Specialist #2 — Content Creator &
    Specialist #3 — Scenario Writer
    (`02_market_to_content` -> `03_content_to_scenario` -> `04_scenario_production`).
"""

# %% [markdown]
# ## CELL 1: Dependencies, Drive Workspace & Pydantic Contracts (0 Tokens)

# %%
!pip install -q -U google-genai google-api-python-client pydantic

import csv
import glob
import json
import os
import time
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Type

from google import genai
from google.colab import drive, files, userdata
from google.genai import types
from googleapiclient.discovery import build
from googleapiclient.errors import HttpError
from pydantic import BaseModel, Field

# 1. Mount Google Drive & initialize Team Assistance subfolders
drive.mount("/content/drive", force_remount=False)

BASE_TEAM_DIR = "/content/drive/MyDrive/Team Assistance"
RAW_EXPORTS_DIR = os.path.join(BASE_TEAM_DIR, "Raw_Exports")
BATCHES_DIR = os.path.join(BASE_TEAM_DIR, "Social_Data_Batches")
HANDOFFS_DIR = os.path.join(BASE_TEAM_DIR, "Agent_Handoffs")

for _folder in (RAW_EXPORTS_DIR, BATCHES_DIR, HANDOFFS_DIR):
    os.makedirs(_folder, exist_ok=True)


# 2. Ingestion & Handoff Transport Contracts
class SocialCommentItem(BaseModel):
    item_id: str
    author: str
    text: str
    like_count: int = 0
    published_at: Optional[str] = None


class SocialDataPacket(BaseModel):
    source_platform: str = Field(
        description="e.g., youtube, instagram_csv, tiktok_csv, drive_export, json_export"
    )
    source_identifier: str = Field(description="Video ID, channel handle, or filename")
    title: str
    collected_at_utc: str
    view_count: Optional[int] = None
    like_count: Optional[int] = None
    comment_count: Optional[int] = None
    items: List[SocialCommentItem] = Field(default_factory=list)


class UnifiedSocialBatch(BaseModel):
    batch_id: str
    created_at_utc: str
    total_sources: int
    total_items: int
    packets: List[SocialDataPacket] = Field(default_factory=list)


class AgentMessageEnvelope(BaseModel):
    """Standardized inter-component transport envelope for clean handoffs."""
    message_id: str
    timestamp_utc: str
    sender: str
    recipient: str
    status: str = Field(description="ready, needs_review, or approved")
    payload: UnifiedSocialBatch


class HandoffPacket(BaseModel):
    """Standardized message contract passed between Leader and Specialist stages."""
    handoff_id: str
    stage: str = Field(
        description="e.g., 01_data_to_market, 02_market_to_content, 03_content_to_scenario, 04_scenario_production"
    )
    timestamp_utc: str
    sender: str
    recipient: str
    status: str = Field(default="needs_review", description="needs_review, approved, or rejected")
    leader_notes: Optional[str] = None
    summary_markdown: str
    structured_data: Dict[str, Any] = Field(default_factory=dict)


# 3. Specialist Output Schemas (Structured JSON for Low-Token Handoffs)
class MarketIntelligenceBrief(BaseModel):
    executive_angle_summary: str = Field(description="2-3 sentences on the core opportunity")
    top_pain_points: List[str] = Field(description="Top 3 concrete audience pain points")
    recommended_hooks: List[str] = Field(description="3 entry angles or hooks")
    key_proof_points: List[str] = Field(description="Facts/quotes grounded strictly in input data")
    handoff_notes_for_content_creator: str = Field(
        description="Tone cues, keywords to emphasize, and pitfalls to avoid"
    )


class ContentCreatorPackage(BaseModel):
    opening_hook_options: List[str] = Field(description="3 scroll-stopping opening lines")
    primary_written_asset: str = Field(description="Complete, brand-aligned body copy/caption")
    core_narrative_beats: List[str] = Field(
        description="Sequential message beats for the Scenario Writer"
    )
    cta_options: List[str] = Field(description="1-2 tailored call-to-action options")
    handoff_notes_for_scenario_writer: str = Field(
        description="Visual tone cues and focal points for scripting"
    )


class ScenarioScene(BaseModel):
    scene_number: int
    timecode: str = Field(description="e.g., 0:00-0:03")
    visual_direction: str = Field(description="Exact framing, action, or B-roll")
    spoken_dialogue: str = Field(description="Voiceover or on-camera line (~130-150 wpm)")
    on_screen_text: str = Field(description="Concise text overlay/caption")
    audio_pacing_cues: str = Field(description="Vocal energy, SFX, or transition cue")


class ScenarioProductionScript(BaseModel):
    format_and_duration: str = Field(description="e.g., Instagram Reel / 30s vertical video")
    scenes: List[ScenarioScene] = Field(description="Scene-by-scene storyboard table")
    production_notes: str = Field(description="Lighting, wardrobe, or editing notes")


print(f"[OK] Cell 1 complete — Drive mounted and all schemas loaded under: {BASE_TEAM_DIR}")


# %% [markdown]
# ## CELL 2: Source Connectors (YouTube + CSV/JSON) & Batch Persistence (0 Tokens)

# %%
FIELD_ALIASES: Dict[str, List[str]] = {
    "item_id": ["item_id", "id", "comment_id", "post_id", "pk", "commentid"],
    "author": [
        "author", "username", "user", "user_name", "handle",
        "ownerusername", "owner_username", "author_name", "name", "author_display_name",
    ],
    "text": [
        "text", "comment", "comment_text", "body", "content",
        "message", "caption", "review", "text_display", "description",
    ],
    "like_count": [
        "like_count", "likes", "like", "digg_count", "upvotes",
        "score", "favorite_count", "likes_count",
    ],
    "published_at": [
        "published_at", "date", "created_at", "timestamp",
        "time", "posted_at", "created_time", "comment_date",
    ],
}


def _pick_field(row: Dict[str, Any], canonical_key: str, default: Any = None) -> Any:
    lowered = {
        str(k).strip().lower().replace(" ", "_"): v
        for k, v in row.items()
        if k is not None
    }
    for alias in FIELD_ALIASES[canonical_key]:
        if alias in lowered and lowered[alias] not in (None, ""):
            return lowered[alias]
    return default


def _safe_int(value: Any, default: int = 0) -> int:
    if value is None or value == "":
        return default
    try:
        return int(float(str(value).replace(",", "").strip()))
    except (ValueError, TypeError):
        return default


def _normalize_rows(rows: List[Dict[str, Any]]) -> List[SocialCommentItem]:
    items: List[SocialCommentItem] = []
    for idx, row in enumerate(rows, start=1):
        text_val = str(_pick_field(row, "text", "")).strip()
        if not text_val:
            continue
        raw_pub = _pick_field(row, "published_at")
        items.append(
            SocialCommentItem(
                item_id=str(_pick_field(row, "item_id", f"row_{idx}")),
                author=str(_pick_field(row, "author", "unknown")).strip(),
                text=text_val,
                like_count=_safe_int(_pick_field(row, "like_count", 0), default=0),
                published_at=str(raw_pub).strip() if raw_pub is not None else None,
            )
        )
    return items


def fetch_youtube_packet(video_id: str, max_comments: int = 10) -> SocialDataPacket:
    """Option A Connector: Fetch YouTube video metadata and top comments."""
    try:
        yt_key = userdata.get("YOUTUBE_API_KEY")
    except Exception:
        yt_key = userdata.get("Temp")

    youtube = build("youtube", "v3", developerKey=yt_key)
    try:
        video_resp = youtube.videos().list(part="snippet,statistics", id=video_id).execute()
        if not video_resp.get("items"):
            raise ValueError(f"No YouTube video found for ID: {video_id}")

        video_info = video_resp["items"][0]
        snippet = video_info["snippet"]
        stats = video_info.get("statistics", {})

        comments: List[SocialCommentItem] = []
        threads_resp = (
            youtube.commentThreads()
            .list(
                part="snippet",
                videoId=video_id,
                maxResults=min(max_comments, 100),
                order="relevance",
                textFormat="plainText",
            )
            .execute()
        )
        for thread in threads_resp.get("items", []):
            top = thread["snippet"]["topLevelComment"]["snippet"]
            comments.append(
                SocialCommentItem(
                    item_id=thread["id"],
                    author=top.get("authorDisplayName", "unknown"),
                    text=top.get("textDisplay", ""),
                    like_count=int(top.get("likeCount", 0)),
                    published_at=top.get("publishedAt"),
                )
            )
    except HttpError as e:
        raise RuntimeError(
            f"YouTube API HttpError {e.resp.status}: {e.reason}. "
            "Verify YouTube Data API v3 is enabled and allowed on your API key."
        ) from e

    return SocialDataPacket(
        source_platform="youtube",
        source_identifier=video_id,
        title=snippet.get("title", ""),
        collected_at_utc=datetime.now(timezone.utc).isoformat(),
        view_count=int(stats["viewCount"]) if "viewCount" in stats else None,
        like_count=int(stats["likeCount"]) if "likeCount" in stats else None,
        comment_count=int(stats["commentCount"]) if "commentCount" in stats else None,
        items=comments,
    )


def ingest_file_to_packet(
    file_path: str,
    source_platform: str = "drive_export",
    title: Optional[str] = None,
    view_count: Optional[int] = None,
    like_count: Optional[int] = None,
) -> SocialDataPacket:
    """Option B Connector: Normalize a .csv or .json export into a SocialDataPacket."""
    ext = os.path.splitext(file_path)[1].lower()
    filename = os.path.basename(file_path)

    if ext == ".csv":
        with open(file_path, mode="r", encoding="utf-8-sig", errors="replace", newline="") as f:
            rows = list(csv.DictReader(f))
        items = _normalize_rows(rows)
    elif ext == ".json":
        with open(file_path, mode="r", encoding="utf-8", errors="replace") as f:
            payload = json.load(f)
        if isinstance(payload, list):
            rows = payload
        elif isinstance(payload, dict):
            if (
                "payload" in payload
                and isinstance(payload["payload"], dict)
                and "packets" in payload["payload"]
            ):
                return SocialDataPacket.model_validate(payload["payload"]["packets"][0])
            rows = (
                payload.get("items")
                or payload.get("comments")
                or payload.get("data")
                or payload.get("records")
                or []
            )
            title = title or payload.get("title")
            view_count = view_count if view_count is not None else payload.get("view_count")
            like_count = like_count if like_count is not None else payload.get("like_count")
        else:
            raise ValueError("Unsupported JSON structure: expected a list or dict.")
        items = _normalize_rows(rows)
    else:
        raise ValueError(f"Unsupported file extension '{ext}'. Use .csv or .json.")

    return SocialDataPacket(
        source_platform=source_platform,
        source_identifier=filename,
        title=title or f"Imported Export ({filename})",
        collected_at_utc=datetime.now(timezone.utc).isoformat(),
        view_count=view_count,
        like_count=like_count,
        comment_count=len(items),
        items=items,
    )


def ingest_latest_from_drive(
    folder_path: str = RAW_EXPORTS_DIR,
    source_platform: str = "drive_export",
    title: Optional[str] = None,
) -> SocialDataPacket:
    """Find and normalize the newest .csv or .json file inside Drive `Raw_Exports`."""
    candidates = [
        f
        for f in glob.glob(os.path.join(folder_path, "*"))
        if os.path.splitext(f)[1].lower() in (".csv", ".json")
    ]
    if not candidates:
        raise FileNotFoundError(
            f"No .csv or .json files found in {folder_path}. "
            "Drop your export file into 'Team Assistance/Raw_Exports' in Drive and re-run."
        )
    newest_file = max(candidates, key=os.path.getmtime)
    return ingest_file_to_packet(
        file_path=newest_file,
        source_platform=source_platform,
        title=title,
    )


def upload_and_ingest(
    source_platform: str = "instagram_csv",
    title: Optional[str] = None,
) -> SocialDataPacket:
    """Interactive Colab file upload fallback when not using Drive `Raw_Exports`."""
    uploaded = files.upload()
    if not uploaded:
        raise RuntimeError("No file uploaded.")
    uploaded_name = next(iter(uploaded.keys()))
    return ingest_file_to_packet(
        file_path=uploaded_name,
        source_platform=source_platform,
        title=title,
    )


def collect_workspace_batch(
    youtube_video_ids: Optional[List[str]] = None,
    max_comments_per_video: int = 10,
    include_raw_exports: bool = True,
    persist_dir: str = BATCHES_DIR,
) -> AgentMessageEnvelope:
    """Merge Option A (YouTube) + Option B (Drive Raw_Exports), deduplicate, and save."""
    packets: List[SocialDataPacket] = []
    seen_ids = set()

    for vid in youtube_video_ids or []:
        pkt = fetch_youtube_packet(vid, max_comments=max_comments_per_video)
        pkt.items = [
            it for it in pkt.items if it.item_id not in seen_ids and not seen_ids.add(it.item_id)
        ]
        packets.append(pkt)

    if include_raw_exports:
        export_files = sorted(
            f
            for f in glob.glob(os.path.join(RAW_EXPORTS_DIR, "*"))
            if os.path.splitext(f)[1].lower() in (".csv", ".json")
        )
        for fpath in export_files:
            pkt = ingest_file_to_packet(fpath, source_platform="drive_export")
            pkt.items = [
                it
                for it in pkt.items
                if it.item_id not in seen_ids and not seen_ids.add(it.item_id)
            ]
            packets.append(pkt)

    batch = UnifiedSocialBatch(
        batch_id=f"batch_{int(time.time())}",
        created_at_utc=datetime.now(timezone.utc).isoformat(),
        total_sources=len(packets),
        total_items=sum(len(p.items) for p in packets),
        packets=packets,
    )
    envelope = AgentMessageEnvelope(
        message_id=str(uuid.uuid4()),
        timestamp_utc=datetime.now(timezone.utc).isoformat(),
        sender="ingestion_bus",
        recipient="market_analyzer",
        status="ready",
        payload=batch,
    )

    json_str = envelope.model_dump_json(indent=2)
    for target in (
        os.path.join(persist_dir, f"{batch.batch_id}.json"),
        os.path.join(persist_dir, "latest_unified_social_batch.json"),
    ):
        with open(target, mode="w", encoding="utf-8") as f:
            f.write(json_str)

    return envelope


def load_latest_envelope_from_drive(
    persist_dir: str = BATCHES_DIR,
) -> AgentMessageEnvelope:
    """Reload the latest persisted batch from Google Drive."""
    latest_path = os.path.join(persist_dir, "latest_unified_social_batch.json")
    with open(latest_path, mode="r", encoding="utf-8") as f:
        return AgentMessageEnvelope.model_validate_json(f.read())


print("[OK] Cell 2 complete — YouTube & Drive CSV/JSON connectors ready.")


# %% [markdown]
# ## CELL 3: Inter-Agent Handoff Bus & Execute Data Collection (0 Tokens)

# %%
def publish_handoff(
    stage: str,
    sender: str,
    recipient: str,
    summary_markdown: str,
    structured_data: Dict[str, Any],
    status: str = "needs_review",
    leader_notes: Optional[str] = None,
    handoffs_dir: str = HANDOFFS_DIR,
) -> Dict[str, str]:
    """Write a stage handoff to Drive as both .json (machine) and .md (human/chat brief)."""
    packet = HandoffPacket(
        handoff_id=f"ho_{int(time.time())}",
        stage=stage,
        timestamp_utc=datetime.now(timezone.utc).isoformat(),
        sender=sender,
        recipient=recipient,
        status=status,
        leader_notes=leader_notes,
        summary_markdown=summary_markdown,
        structured_data=structured_data,
    )

    json_path = os.path.join(handoffs_dir, f"{stage}.json")
    md_path = os.path.join(handoffs_dir, f"{stage}.md")

    with open(json_path, mode="w", encoding="utf-8") as f:
        f.write(packet.model_dump_json(indent=2))

    md_doc = (
        f"# Handoff: {stage}\n\n"
        f"- **Handoff ID:** `{packet.handoff_id}`\n"
        f"- **From:** `{packet.sender}` -> **To:** `{packet.recipient}`\n"
        f"- **Status:** `{packet.status}`\n"
        f"- **Timestamp (UTC):** `{packet.timestamp_utc}`\n"
        + (f"- **Leader Notes:** {packet.leader_notes}\n" if packet.leader_notes else "")
        + f"\n---\n\n{packet.summary_markdown}\n"
    )
    with open(md_path, mode="w", encoding="utf-8") as f:
        f.write(md_doc)

    return {"json_path": json_path, "md_path": md_path}


def read_handoff(stage: str, handoffs_dir: str = HANDOFFS_DIR) -> HandoffPacket:
    """Load a stage handoff packet from Google Drive."""
    json_path = os.path.join(handoffs_dir, f"{stage}.json")
    with open(json_path, mode="r", encoding="utf-8") as f:
        return HandoffPacket.model_validate_json(f.read())


def approve_handoff(
    stage: str,
    leader_notes: Optional[str] = None,
    handoffs_dir: str = HANDOFFS_DIR,
) -> HandoffPacket:
    """Mark a stage handoff as approved so the next specialist stage can consume it."""
    packet = read_handoff(stage, handoffs_dir=handoffs_dir)
    packet.status = "approved"
    if leader_notes:
        packet.leader_notes = leader_notes
    publish_handoff(
        stage=packet.stage,
        sender=packet.sender,
        recipient=packet.recipient,
        summary_markdown=packet.summary_markdown,
        structured_data=packet.structured_data,
        status="approved",
        leader_notes=packet.leader_notes,
        handoffs_dir=handoffs_dir,
    )
    return packet


def build_compact_prompt_context(
    batch: UnifiedSocialBatch,
    max_items_per_source: int = 15,
    max_chars_per_item: int = 240,
) -> str:
    """Strip UUIDs, timestamps, and boilerplate metadata to minimize input tokens."""
    compact_lines = [
        f"Batch: {batch.batch_id} | Sources: {batch.total_sources} | Total Items: {batch.total_items}"
    ]
    for pkt in batch.packets:
        compact_lines.append(f"\n[{pkt.source_platform}] {pkt.title}")
        sorted_items = sorted(pkt.items, key=lambda x: x.like_count, reverse=True)
        for it in sorted_items[:max_items_per_source]:
            clean_text = " ".join(it.text.split())[:max_chars_per_item]
            compact_lines.append(f"- ({it.like_count} likes) {it.author}: {clean_text}")
    return "\n".join(compact_lines)


# --- Execute Ingestion & Publish Stage 01 Handoff Card ---
YOUTUBE_VIDEO_IDS: List[str] = []  # e.g. ["dQw4w9WgXcQ"]
MAX_COMMENTS_PER_VIDEO = 10
INCLUDE_DRIVE_RAW_EXPORTS = True

if YOUTUBE_VIDEO_IDS or INCLUDE_DRIVE_RAW_EXPORTS:
    current_env = collect_workspace_batch(
        youtube_video_ids=YOUTUBE_VIDEO_IDS,
        max_comments_per_video=MAX_COMMENTS_PER_VIDEO,
        include_raw_exports=INCLUDE_DRIVE_RAW_EXPORTS,
    )
else:
    current_env = load_latest_envelope_from_drive()

summary_lines = [
    f"### Unified Social Data Batch (`{current_env.payload.batch_id}`)",
    f"- **Total Sources:** {current_env.payload.total_sources}",
    f"- **Total Normalized Items:** {current_env.payload.total_items}\n",
]
for pkt in current_env.payload.packets:
    summary_lines.append(f"#### Source: `{pkt.source_platform}` — {pkt.title}")
    for it in pkt.items[:5]:
        summary_lines.append(f"- **[{it.author}]** ({it.like_count} likes): {it.text}")
    summary_lines.append("")

handoff_paths = publish_handoff(
    stage="01_data_to_market",
    sender="ingestion_bus",
    recipient="market_analyzer",
    summary_markdown="\n".join(summary_lines),
    structured_data=current_env.payload.model_dump(),
    status="needs_review",
    leader_notes="Unified data packet ready for review and Market Analyzer routing.",
)

print("[PASS] Cell 3 complete — 01_data_to_market published in Drive (0 tokens used):")
print("  JSON Contract :", handoff_paths["json_path"])
print("  Markdown Brief:", handoff_paths["md_path"])


# %% [markdown]
# ## CELL 4: Specialist #1 — Market Analyzer (`01_data_to_market` -> `02_market_to_content`)

# %%
PRIMARY_MODEL = "gemini-3.8-flash"
_gemini_client: Optional[genai.Client] = None


def get_gemini_client() -> genai.Client:
    """Initialize the Gemini client lazily only when an LLM call is triggered."""
    global _gemini_client
    if _gemini_client is None:
        _gemini_client = genai.Client(api_key=userdata.get("Temp"))
    return _gemini_client


def ask_gemini(
    prompt: str,
    model: str = PRIMARY_MODEL,
    system_instruction: Optional[str] = None,
    response_schema: Optional[Type[BaseModel]] = None,
    max_output_tokens: int = 550,
    temperature: float = 0.3,
) -> str:
    """Execute a single direct Gemini API call with zero automatic retry loops."""
    client = get_gemini_client()
    config_kwargs: Dict[str, Any] = {
        "max_output_tokens": max_output_tokens,
        "temperature": temperature,
    }
    if system_instruction:
        config_kwargs["system_instruction"] = system_instruction
    if response_schema is not None:
        config_kwargs["response_mime_type"] = "application/json"
        config_kwargs["response_schema"] = response_schema

    response = client.models.generate_content(
        model=model,
        contents=prompt,
        config=types.GenerateContentConfig(**config_kwargs),
    )
    return response.text


def run_market_analyzer(
    niche_context: str = "Fashion design & apparel brand for Instagram audience",
    model: str = PRIMARY_MODEL,
    max_output_tokens: int = 500,
) -> HandoffPacket:
    """Consume `01_data_to_market` and publish structured `02_market_to_content` brief."""
    incoming = read_handoff("01_data_to_market")
    batch = UnifiedSocialBatch.model_validate(incoming.structured_data)
    compact_context = build_compact_prompt_context(
        batch,
        max_items_per_source=15,
        max_chars_per_item=220,
    )

    prompt = (
        f"Company/Niche Context: {niche_context}\n"
        "Analyze the social data batch below and produce a concise Market Intelligence Brief. "
        "Ground all proof points strictly in the provided comments.\n\n"
        f"{compact_context}"
    )
    raw_json = ask_gemini(
        prompt=prompt,
        model=model,
        system_instruction=(
            "You are Specialist #1 (Market Analyzer). Extract concrete pain points, "
            "high-converting hooks, grounded proof points, and clear handoff cues. Be concise."
        ),
        response_schema=MarketIntelligenceBrief,
        max_output_tokens=max_output_tokens,
    )
    brief = MarketIntelligenceBrief.model_validate_json(raw_json)

    md_summary = (
        "### Market Intelligence Brief\n\n"
        f"**Executive Angle Summary:** {brief.executive_angle_summary}\n\n"
        "**Top 3 Audience Pain Points:**\n"
        + "\n".join(f"- {p}" for p in brief.top_pain_points)
        + "\n\n**3 Recommended Hooks / Entry Angles:**\n"
        + "\n".join(f"- {h}" for h in brief.recommended_hooks)
        + "\n\n**Key Proof Points (Grounded in Data):**\n"
        + "\n".join(f"- {k}" for k in brief.key_proof_points)
        + f"\n\n**Handoff Notes for Content Creator:** {brief.handoff_notes_for_content_creator}"
    )

    paths = publish_handoff(
        stage="02_market_to_content",
        sender="market_analyzer",
        recipient="content_creator",
        summary_markdown=md_summary,
        structured_data=brief.model_dump(),
        status="needs_review",
        leader_notes="Review Market Intelligence Brief before approving Content Creator.",
    )
    print("[PASS] Specialist #1 (Market Analyzer) complete -> 02_market_to_content:")
    print("  JSON:", paths["json_path"])
    print("  MD  :", paths["md_path"])
    return read_handoff("02_market_to_content")


# Toggle to True when ready to run Specialist #1 (1 Gemini call)
RUN_MARKET_ANALYZER = False
COMPANY_NICHE = "Fashion design & apparel brand for Instagram audience"

if RUN_MARKET_ANALYZER:
    market_handoff = run_market_analyzer(niche_context=COMPANY_NICHE)
    print("\n" + market_handoff.summary_markdown)
else:
    print("[SKIPPED] RUN_MARKET_ANALYZER is False — 0 tokens consumed.")


# %% [markdown]
# ## CELL 5: Specialist #2 (Content Creator) & Specialist #3 (Scenario Writer)
# Run each stage independently on demand. Keep `REQUIRE_LEADER_APPROVAL = True`
# so you can review each `.md` handoff in Drive before spending tokens on the next stage.

# %%
def run_content_creator(
    brand_voice: str = "Modern, editorial, warm, and authoritative",
    target_format: str = "Instagram Reel spoken script + caption",
    require_approval: bool = True,
    model: str = PRIMARY_MODEL,
    max_output_tokens: int = 650,
) -> HandoffPacket:
    """
    Specialist #2: Reads `02_market_to_content`, drafts brand-aligned copy & narrative beats,
    and publishes `03_content_to_scenario` to Google Drive.
    """
    incoming = read_handoff("02_market_to_content")
    if require_approval and incoming.status != "approved":
        raise PermissionError(
            "Handoff '02_market_to_content' is still 'needs_review'. "
            "Review the .md file in Drive, then run: "
            "approve_handoff('02_market_to_content', 'Approved by CEO')"
        )

    brief = MarketIntelligenceBrief.model_validate(incoming.structured_data)

    # Compact input payload to keep input tokens minimal
    compact_brief = (
        f"Angle: {brief.executive_angle_summary}\n"
        f"Pain Points: {' | '.join(brief.top_pain_points)}\n"
        f"Hooks: {' | '.join(brief.recommended_hooks)}\n"
        f"Proof: {' | '.join(brief.key_proof_points)}\n"
        f"Notes: {brief.handoff_notes_for_content_creator}"
    )

    prompt = (
        f"Brand Voice: {brand_voice}\n"
        f"Target Format: {target_format}\n"
        "Transform this Market Intelligence Brief into a structured Content Creator Package "
        "with 3 opening hooks, complete body copy, sequential narrative beats, CTAs, and "
        "visual handoff notes for the Scenario Writer.\n\n"
        f"{compact_brief}"
    )

    raw_json = ask_gemini(
        prompt=prompt,
        model=model,
        system_instruction=(
            "You are Specialist #2 (Content Creator). Write crisp, engaging, non-generic "
            "copy tailored to the brand voice and structured for visual scripting."
        ),
        response_schema=ContentCreatorPackage,
        max_output_tokens=max_output_tokens,
    )
    pkg = ContentCreatorPackage.model_validate_json(raw_json)

    md_summary = (
        f"### Content Creator Package ({target_format})\n\n"
        "**3 Opening Hook Options:**\n"
        + "\n".join(f"- {h}" for h in pkg.opening_hook_options)
        + f"\n\n**Primary Written Asset:**\n{pkg.primary_written_asset}\n\n"
        "**Core Spoken Narrative / Key Beats:**\n"
        + "\n".join(f"{idx}. {b}" for idx, b in enumerate(pkg.core_narrative_beats, 1))
        + "\n\n**Call to Action (CTA) Options:**\n"
        + "\n".join(f"- {c}" for c in pkg.cta_options)
        + f"\n\n**Handoff Notes for Scenario Writer:** {pkg.handoff_notes_for_scenario_writer}"
    )

    paths = publish_handoff(
        stage="03_content_to_scenario",
        sender="content_creator",
        recipient="scenario_writer",
        summary_markdown=md_summary,
        structured_data=pkg.model_dump(),
        status="needs_review",
        leader_notes="Review Content Creator Package before approving Scenario Writer.",
    )
    print("[PASS] Specialist #2 (Content Creator) complete -> 03_content_to_scenario:")
    print("  JSON:", paths["json_path"])
    print("  MD  :", paths["md_path"])
    return read_handoff("03_content_to_scenario")


def run_scenario_writer(
    video_format: str = "Instagram Reel (30 seconds, vertical 9:16)",
    require_approval: bool = True,
    model: str = PRIMARY_MODEL,
    max_output_tokens: int = 750,
) -> HandoffPacket:
    """
    Specialist #3: Reads `03_content_to_scenario`, builds a timecoded scene-by-scene
    storyboard script, and publishes `04_scenario_production` to Google Drive.
    """
    incoming = read_handoff("03_content_to_scenario")
    if require_approval and incoming.status != "approved":
        raise PermissionError(
            "Handoff '03_content_to_scenario' is still 'needs_review'. "
            "Review the .md file in Drive, then run: "
            "approve_handoff('03_content_to_scenario', 'Approved for production')"
        )

    pkg = ContentCreatorPackage.model_validate(incoming.structured_data)

    # Compact input payload to minimize token usage
    compact_content = (
        f"Best Hook: {pkg.opening_hook_options[0] if pkg.opening_hook_options else ''}\n"
        f"Narrative Beats: {' -> '.join(pkg.core_narrative_beats)}\n"
        f"CTA: {pkg.cta_options[0] if pkg.cta_options else ''}\n"
        f"Visual Notes: {pkg.handoff_notes_for_scenario_writer}"
    )

    prompt = (
        f"Target Video Format & Duration: {video_format}\n"
        "Convert these narrative beats into a production-ready scene-by-scene script. "
        "Scene 1 (0:00-0:03) must deliver an immediate visual + verbal hook. Keep spoken "
        "dialogue paced at ~130-150 words per minute.\n\n"
        f"{compact_content}"
    )

    raw_json = ask_gemini(
        prompt=prompt,
        model=model,
        system_instruction=(
            "You are Specialist #3 (Scenario Writer). Produce a tight, actionable, "
            "scene-by-scene visual storyboard with exact shot direction, spoken lines, "
            "on-screen text, and audio/pacing cues."
        ),
        response_schema=ScenarioProductionScript,
        max_output_tokens=max_output_tokens,
    )
    script = ScenarioProductionScript.model_validate_json(raw_json)

    table_rows = [
        f"### Production Storyboard Script ({script.format_and_duration})\n",
        "| Scene # & Timecode | Visual / Shot Direction | Spoken Dialogue / VO | On-Screen Text | Audio / Pacing Cues |",
        "| :--- | :--- | :--- | :--- | :--- |",
    ]
    for sc in script.scenes:
        # Escape pipe characters inside table cells
        vis = sc.visual_direction.replace("|", "/")
        dlg = sc.spoken_dialogue.replace("|", "/")
        txt = sc.on_screen_text.replace("|", "/")
        aud = sc.audio_pacing_cues.replace("|", "/")
        table_rows.append(
            f"| **Scene {sc.scene_number}** ({sc.timecode}) | {vis} | {dlg} | {txt} | {aud} |"
        )
    table_rows.append(f"\n**Production Notes:** {script.production_notes}")

    paths = publish_handoff(
        stage="04_scenario_production",
        sender="scenario_writer",
        recipient="ceo_leader",
        summary_markdown="\n".join(table_rows),
        structured_data=script.model_dump(),
        status="needs_review",
        leader_notes="Final production storyboard ready for CEO sign-off.",
    )
    print("[PASS] Specialist #3 (Scenario Writer) complete -> 04_scenario_production:")
    print("  JSON:", paths["json_path"])
    print("  MD  :", paths["md_path"])
    return read_handoff("04_scenario_production")


# ==============================================================================
# Cell 5 Execution Controls (Toggle One Stage at a Time to Control Tokens)
# ==============================================================================
REQUIRE_LEADER_APPROVAL = True
RUN_CONTENT_CREATOR = False   # Step A: Set True after approving '02_market_to_content'
RUN_SCENARIO_WRITER = False   # Step B: Set True after approving '03_content_to_scenario'

# Quick CEO approval helpers (uncomment the stage you just reviewed in Drive):
# approve_handoff("02_market_to_content", leader_notes="Approved for Content Creator")
# approve_handoff("03_content_to_scenario", leader_notes="Approved for Scenario Writer")

if RUN_CONTENT_CREATOR:
    content_handoff = run_content_creator(
        brand_voice="Modern, editorial, warm, and authoritative",
        target_format="Instagram Reel spoken script + caption",
        require_approval=REQUIRE_LEADER_APPROVAL,
    )
    print("\n" + content_handoff.summary_markdown)
else:
    print("[SKIPPED] RUN_CONTENT_CREATOR is False — 0 tokens consumed.")

if RUN_SCENARIO_WRITER:
    scenario_handoff = run_scenario_writer(
        video_format="Instagram Reel (30 seconds, vertical 9:16)",
        require_approval=REQUIRE_LEADER_APPROVAL,
    )
    print("\n" + scenario_handoff.summary_markdown)
else:
    print("[SKIPPED] RUN_SCENARIO_WRITER is False — 0 tokens consumed.")
