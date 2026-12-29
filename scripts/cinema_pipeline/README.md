# Personal OS — 30-Minute Pixar-Quality 3D Cinema Pipeline

A resumable, broadcast-grade 7-stage AI film production orchestrator built on Google's official 2026 Gemini media stack and `ffmpeg`.

## Architecture Overview

| Stage | Responsibility | Engine |
|---|---|---|
| **1. Research & 3-Act Bible** | Cultural/domain accuracy, 3-Act pacing, word-budgeted dialogue (`~2.45 words/sec`), and viral Shorts hooks | `gemini-helium` / `gemini-4-neon` (Interactions API JSON schema) |
| **2. Locked Character DNA** | Front, 3/4, and expression turnaround sheets uploaded once to Files API so every character looks identical from `00:00` to `30:00` | `gemini-nano-banana-2.1` / `gemini-nano-banana-3` |
| **3. Zero-Pause Dialogues** | Multi-speaker expressive WAV stems (`speech_metadata` acting styles) followed immediately by `ffmpeg silenceremove` stripping leading/trailing dead air and compressing pauses > `180ms` | `gemini-3.8-flash-tts` (`v1beta`) + `ffmpeg` |
| **4. Original Orchestral Score** | Cohesive 48 kHz stereo strictly-instrumental film score stems | `lyria-4` (`v1beta`, WAV) |
| **5. Pixar 3D Video Clips** | Modular `10s`–`15s` clips (`1080p` / `4K` @ `24 fps`) referencing up to 6 locked character/set sheets, cached per shot so crashes never re-bill | `gemini-omni-1.2-flash` |
| **5B. Studio Quality Gate Loop** | Objective FFmpeg Broadcast Signal QC (`blackdetect`, `freezedetect`, `silencedetect`, `volumedetect`) + 8-Dimension VBench-2.0 / Pixar Multimodal Critic that feeds corrections back into Omni 1.2 (`previous_interaction_id` edit or upgraded prompt regen) with a **Pre-Post Score Rollback Guard** until ≥ 90/100 | `ffmpeg` + `gemini-helium` / `gemini-4-neon` |
| **6. Master Feature Mix** | Raw clip audio stripped (`-an`); continuous dialogue stem drives `ffmpeg sidechaincompress` (`-16` to `-19 dB` smooth BGM ducking during speech + fade-in/fade-out) normalized to YouTube `-14 LUFS`, followed by final Master Broadcast QC | `ffmpeg` |
| **7. Auto YouTube Shorts (9:16)** | Highlight scenes automatically reframed to `1080×1920` with burned hook titles and mastered audio | `ffmpeg` |

## Quick Start

### 1. Run the \$0 Offline Broadcast Verification Test
Proves zero-pause silence trimming, automatic sidechain BGM ducking (`> 15 dB` drop under dialogue), FFmpeg Broadcast Signal QC (`broadcastScore` 100/100), 16:9 Master assembly, and 9:16 YouTube Short rendering without any API key:

```bash
python3 scripts/cinema_pipeline/produce_film.py --demo-verify --out /tmp/cinema_verify
```

### 2. Produce a Full Film From Personal OS Cinema Studio
1. Open **Cinema Studio** (`https://my-personal-os.cloud.run/?tab=studio`).
2. Design your story, lock cast voices, edit shots, tune your Quality Gate target (`--quality-gate 90`), and click **Export Blueprint JSON**.
3. Install prerequisites (`pip install -U google-genai` and `ffmpeg`) and run:

```bash
export GEMINI_API_KEY="your-gemini-api-key"
python3 scripts/cinema_pipeline/produce_film.py \
  --blueprint film_rama_30m_blueprint.json \
  --resolution 1080p \
  --quality-gate 90 \
  --max-retries 3 \
  --max-shots 4 \
  --out ./renders/rama_pilot
```

Remove `--max-shots 4` when ready to render all shots in the blueprint. Every completed character sheet, WAV stem, MP4 shot, and per-shot QC audit report (`05_qc_reports/shot_XXXX_qc_history.json`) is cached on disk so rerunning resumes cleanly where it left off.
