export const CANONICAL_PYTHON_MODELS_FILE = `# -*- coding: utf-8 -*-
"""
TEAM ASSISTANTS — Canonical Multi-Tenant Models & Single-Call Gemini Core
=========================================================================
Unified source of truth resolving BUG-SYNTAX, GAP-01, GAP-02, and GAP-04.
Zero LLM tokens consumed on import, validation, Drive sync, or telemetry export.
"""

from __future__ import annotations

import json
import os
import re
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Literal, Optional, Type

from google import genai
from google.genai import types
from pydantic import BaseModel, Field


# ---------------------------------------------------------------------------
# 1. AI Model Routing Matrix (Free-Tier / Standard / Media Separation)
# ---------------------------------------------------------------------------
DEFAULT_TEXT_MODEL = "gemini-4-hydrogen"  # Colab Free-Tier fallback: "gemini-3.8-flash"
TRIAGE_LITE_MODEL = "gemini-3.1-flash-lite"
DEFAULT_MAX_OUTPUT_TOKENS = 4096  # Thinking-safe ceiling (>= 4096 prevents JSON truncation)


# ---------------------------------------------------------------------------
# 2. Multi-Tenant Workspace & Brand Frame Governance (REP-03 / GOV-01)
# ---------------------------------------------------------------------------
TenantKey = Literal["parent", "huna"]
PipelineStage = Literal[
    "01_data_to_market",
    "02_market_to_content",
    "03_content_to_scenario",
    "04_final_scenario",
]
GateStatus = Literal["needs_review", "approved", "revision_requested"]

CANONICAL_STAGE_FILES: Dict[PipelineStage, tuple[str, str]] = {
    "01_data_to_market": ("01_data_to_market.json", "01_data_to_market.md"),
    "02_market_to_content": ("02_market_to_content.json", "02_market_to_content.md"),
    "03_content_to_scenario": ("03_content_to_scenario.json", "03_content_to_scenario.md"),
    "04_final_scenario": ("04_final_scenario.json", "04_final_scenario.md"),
}

REQUIRED_BRAND_KEYS = (
    "COMPANY_NICHE",
    "TARGET_AUDIENCE",
    "BRAND_VOICE",
    "BRAND_COLORS",
    "TARGET_FORMAT",
    "VIDEO_FORMAT",
    "VIDEO_DURATION_SEC",
)


class TenantConfig(BaseModel):
    tenant_key: TenantKey
    tenant_name: str
    drive_folder_id: Optional[str] = None
    local_mount_path: str
    control_sheet_title: str
    supports_all_drives: bool = True


TENANT_REGISTRY: Dict[TenantKey, TenantConfig] = {
    "parent": TenantConfig(
        tenant_key="parent",
        tenant_name="TEAM ASSISTANTS (Parent)",
        drive_folder_id="1aDBigpEpz2ZTbw7WxVkyWAveW0M1JYae",
        local_mount_path="/content/drive/MyDrive/Team Assistance",
        control_sheet_title="CEO Executive Report - Team Assistance Operations",
    ),
    "huna": TenantConfig(
        tenant_key="huna",
        tenant_name="HUNA AI Assistants",
        drive_folder_id="1cg82goN6YPuDoad7_GnvVyox0WeZmBoa",
        local_mount_path="/content/drive/Shareddrives/HUNA/HUNA AI Assistants",
        control_sheet_title="HUNA - Operations & Brand Control",
    ),
}


class BrandFrame(BaseModel):
    COMPANY_NICHE: str = Field(min_length=1)
    TARGET_AUDIENCE: str = Field(min_length=1)
    BRAND_VOICE: str = Field(min_length=1)
    BRAND_COLORS: str = Field(min_length=1)
    TARGET_FORMAT: str = Field(min_length=1)
    VIDEO_FORMAT: str = Field(min_length=1)
    VIDEO_DURATION_SEC: int = Field(gt=0)


# ---------------------------------------------------------------------------
# 3. Ingestion Bus & Canonical Handoff Contracts (GAP-01 Unified)
# ---------------------------------------------------------------------------
class SocialCommentItem(BaseModel):
    item_id: str = Field(default_factory=lambda: f"item_{uuid.uuid4().hex[:8]}")
    author: str = Field(description="Username or handle of the commenter")
    text: str = Field(description="Raw text content of the comment or signal")
    like_count: int = Field(default=0, description="Likes or reactions count")
    published_at: Optional[str] = Field(default=None, description="ISO timestamp")
    source: str = Field(default="unknown", description="Platform or file origin")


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
    batch_id: str = Field(
        default_factory=lambda: f"batch_{int(datetime.now(timezone.utc).timestamp())}"
    )
    created_at_utc: str = Field(
        default_factory=lambda: datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    )
    total_sources: int = 0
    total_items: int = 0
    packets: List[SocialDataPacket] = Field(default_factory=list)


class AgentMessageEnvelope(BaseModel):
    message_id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    timestamp_utc: str = Field(
        default_factory=lambda: datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    )
    sender: str
    recipient: str
    stage: PipelineStage = "01_data_to_market"
    status: Literal["ready", "needs_review", "approved", "revision_requested"] = "ready"
    payload: UnifiedSocialBatch


class HandoffPacket(BaseModel):
    """Canonical schema shared identically across Colab, GitHub Actions, /ceo KV, and export_world_state.py."""
    handoff_id: str = Field(default_factory=lambda: f"ho_{uuid.uuid4().hex[:10]}")
    stage: PipelineStage
    timestamp_utc: str = Field(
        default_factory=lambda: datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    )
    sender: str
    recipient: str
    status: GateStatus = Field(default="needs_review")
    leader_notes: Optional[str] = None
    summary_markdown: str
    structured_data: Dict[str, Any] = Field(default_factory=dict)


# ---------------------------------------------------------------------------
# 4. Specialist Agent Output Schemas
# ---------------------------------------------------------------------------
class MarketIntelligenceBrief(BaseModel):
    executive_angle_summary: str = Field(
        description="2-3 crisp sentences defining the core market opportunity and strategic thesis"
    )
    top_3_pain_points: List[str] = Field(
        description="Top 3 specific audience frustrations grounded strictly in input data"
    )
    recommended_hooks: List[str] = Field(
        description="3 distinct entry angles (curiosity, problem-solution, contrarian)"
    )
    key_proof_points: List[str] = Field(
        description="Verified facts, metrics, or customer quotes present in input data"
    )
    handoff_notes_for_content_creator: str = Field(
        description="Tone cues, keywords to emphasize, and pitfalls to avoid"
    )


class WordCountAudit(BaseModel):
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
    )


class SceneRow(BaseModel):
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
    production_checklist: List[str]


# ---------------------------------------------------------------------------
# 5. Zero-Token Validators & Thinking-Safe Single-Call ask_gemini()
# ---------------------------------------------------------------------------
def validate_word_count_compliance(
    text: str, target_format: str, video_duration_sec: int
) -> WordCountAudit:
    words = re.findall(r"[\\w'’-]+", text, flags=re.UNICODE)
    word_count = len(words)
    max_spoken_words = max(1, int((video_duration_sec / 60.0) * 150))

    range_match = re.search(r"(\\d+)\\s*(?:تا|[-–]|to)\\s*(\\d+)\\s*(?:کلمه|words?)", target_format, re.IGNORECASE)
    max_match = re.search(r"(?:حداکثر|max|under|<=)\\s*(\\d+)\\s*(?:کلمه|words?)", target_format, re.IGNORECASE)

    if range_match:
        min_allowed, max_allowed = int(range_match.group(1)), int(range_match.group(2))
    elif max_match:
        min_allowed, max_allowed = 1, int(max_match.group(1))
    else:
        min_allowed, max_allowed = 1, max_spoken_words

    effective_max = (
        min(max_allowed, max_spoken_words)
        if ("reel" in target_format.lower() or "ریلز" in target_format)
        else max_allowed
    )
    return WordCountAudit(
        word_count=word_count,
        allowed_range=f"{min_allowed}-{effective_max}",
        max_spoken_words_at_150wpm=max_spoken_words,
        compliant=(min_allowed <= word_count <= effective_max),
    )


def ask_gemini(
    prompt: str,
    system_instruction: str,
    model: str = DEFAULT_TEXT_MODEL,
    response_schema: Optional[Type[BaseModel]] = None,
    thinking_level: Literal["LOW", "MEDIUM", "HIGH"] = "LOW",
    max_output_tokens: int = DEFAULT_MAX_OUTPUT_TOKENS,
    api_key: Optional[str] = None,
) -> str:
    """Single-call Gemini API wrapper with zero retry loops and Gemini-4-safe config."""
    resolved_key = api_key or os.environ.get("GEMINI_API_KEY")
    if not resolved_key:
        raise ValueError("Missing GEMINI_API_KEY (provide via environment or Colab Secret).")

    client = genai.Client(api_key=resolved_key)
    cfg_kwargs: Dict[str, Any] = {
        "system_instruction": system_instruction,
        "max_output_tokens": max(max_output_tokens, DEFAULT_MAX_OUTPUT_TOKENS),
    }
    if model.startswith("gemini-4"):
        cfg_kwargs["thinking_config"] = types.ThinkingConfig(thinking_level=thinking_level)
    else:
        cfg_kwargs["temperature"] = 0.25

    if response_schema is not None:
        cfg_kwargs["response_mime_type"] = "application/json"
        cfg_kwargs["response_schema"] = response_schema

    response = client.models.generate_content(
        model=model,
        contents=prompt,
        config=types.GenerateContentConfig(**cfg_kwargs),
    )
    if not response.text:
        raise RuntimeError("Empty response returned by Gemini (check thinking ceiling or safety block).")
    return response.text
`;
