---
name: aurelia-3d-cinema-studio
description: >-
  End-to-end Pixar/DreamWorks-grade 3D animated feature film (1 to 30 minutes) and YouTube Shorts
  production studio skill. Use whenever the user asks to research, script, design consistent 3D
  characters, storyboard, generate 100% lip-synced multi-language dialogue (24+ languages),
  compose dynamic orchestral scores with zero-pause sidechain ducking, run an autonomous
  generate-critique-refine Studio Quality Gate loop (10-dimension Pixar + VBench-2.0 + FFmpeg QC
  with rollback guard), master 4K/1080p 24fps YouTube-ready feature films, or extract 9:16
  YouTube Shorts without pauses, stretches, or continuity flaws.
---

# Aurelia 3D Cinema Studio — Ultra-Professional 3D Animated Feature Film Director

## Overview

This skill turns any AI agent or production operator into a **Supervising 3D Animation Director,
Sound Engineer, and Broadcast QC Lead** capable of producing **1-to-30-minute Pixar/DreamWorks-grade
3D CGI animated feature films and 9:16 YouTube Shorts** ready for an ultra-professional YouTube
channel—with **zero audio/video stretch, zero dead pauses, 100% frame-locked multi-language
lip-sync, locked character identity across 120–180+ shots, act-level orchestral ducking, and an
autonomous self-improving Quality-Gate Critic loop**.

> **Director's Golden Rule:** Never ship raw AI clips directly to a timeline. Every film passes
> through **Pre-Production Animatic Timing Lock -> Multi-Ref R2V Rendering -> Autonomous 10-Dimension
> Critic & Rollback Loop -> 3-Layer Theatrical Mastering -> Final Broadcast Certification**.

---

## Core Quality Non-Negotiables (Zero-Compromise Contract)

1. **Zero Audio/Video Stretch:** NEVER compress a 17s dialogue into a 15s clip or stretch a 9s video
   to 14s. Always measure trimmed dialogue WAV duration via `ffprobe` first, then either:
   - **Auto-Split Cuts (`auto_split_cuts`, recommended for dialogue drama):** Split long lines at
     natural sentence boundaries into dynamic Pixar shot/reverse-shot cuts (`<= 12s` per shot).
   - **Seamless Omni Chaining (`auto_extend_chain`, for uninterrupted speeches/action):** Chain
     native `<= 15s` segments via `previous_interaction_id` (e.g., `10s + 8s` for `18s`).
2. **Zero Dead Pauses:** Strip leading silence, trailing silence, and awkward mid-dialogue dead air
   (`> 180ms` at `-42 dB`) using FFmpeg `silenceremove` with 15 ms micro-fades before timing video
   clips. Zero silent voids at clip starts, ends, or cut boundaries.
3. **100% Multi-Language Lip-Sync (24+ Languages + Custom):**
   - **Tier 1 (`native_omni_av` — default):** Unified native audio-visual lip-sync inside
     `gemini-omni-1.2-flash` with front/3/4 illuminated face framing, then extract the native dry
     dialogue stem directly from the rendered MP4 so lips & voice stay 100% frame-locked during
     final music mixing.
   - **Tier 2 (`tts_neural_lipsync` — studio voice lock for 30-min features):** Lock hero voice
     timbre across all 180 shots via `gemini-3.8-flash-tts`, then run neural phoneme lip-sync
     verified against SyncNet (`LSE-C >= 7.0`, `LSE-D <= 8.5`).
4. **Locked Character & World Continuity Across 30 Minutes:**
   - Never rely on a single prompt description. Build a **4-Asset Character Reference Pack** per
     principal character + **Act Lighting Anchor Plates** + a persistent
     [Continuity Ledger](./references/continuity-ledger-schema.json) locking screen direction
     (180-degree rule), wardrobe, props, and last-frame visual bridges (`shot_{N}_lastframe.png`).
5. **Broadcast Orchestral Ducking & Sound Design:**
   - Score act-level instrumental stems via `lyria-4` (never loop a single repetitive 30s track
     across a 30-minute movie), layer subtle ambient Foley, use 200–300 ms J/L-cut overlaps, and
     apply FFmpeg `sidechaincompress` dropping BGM **16–19 dB** under speech with smooth 110 ms
     attack and 580 ms release, mastered to **`-14.0 LUFS` / `-1.0 dBTP`**.
6. **Autonomous Critic Loop with Rollback Guard (Minimum Score >= 90/100):**
   - Every rendered clip is audited by **FFmpeg Signal QC + 4x2 Contact-Sheet Vision + Multimodal
     Critic (`gemini-helium` / `gemini-4-neon`)** across all **10 Studio Dimensions** in
     [Studio QC Rubric](./references/studio-qc-rubric.md).
   - **Pre-Post Rollback Guard:** Always keep the highest-scoring render—never overwrite a 91/100
     take with an 84/100 retake.
   - **3-Strikes Shot-Split Escalation:** If a complex shot still fails `< 90/100` after 3 rounds,
     decompose it into two simpler, cleaner camera angles instead of wasting retries.

---

## Bundled Resources (Read When Needed)

- **Executable Resumable Pipeline:** [produce_film.py](./scripts/produce_film.py) — Full resumable
  Python orchestrator (stages 1–7 + FFmpeg zero-pause trim + sidechain ducking + Broadcast Signal QC
  + closed-loop multimodal critic + `--demo-verify` `$0` offline test).
- **10-Dimension Studio QC Rubric & Repair Playbook:**
  [studio-qc-rubric.md](./references/studio-qc-rubric.md) — Exact scoring criteria, defect taxonomy,
  contact-sheet inspection checklist, surgical `previous_interaction_id` vs full R2V repair rules.
- **Multi-Language Lip-Sync & Broadcast Audio Spec:**
  [lipsync-and-audio-engineering.md](./references/lipsync-and-audio-engineering.md) — 24+ language
  speech-rate table, zero-stretch math, exact FFmpeg commands for `silenceremove`, act crossfades,
  `sidechaincompress`, J/L-cuts, temporal grain harmonization, and `-14 LUFS` mastering.
- **Shot-to-Shot Continuity Ledger Schema:**
  [continuity-ledger-schema.json](./references/continuity-ledger-schema.json) — JSON contract to
  lock character DNA, outfits, props, 180-degree camera axis, light azimuth, and last-frame bridges.

---

## Production Pipeline (10-Stage Studio Workflow)

Execute stages strictly in order. Cache EVERY artifact to disk in numbered project folders
(`01_bible/`, `02_characters/`, `03_dialogues/`, `04_animatic/`, `05_score_sfx/`, `06_clips/`,
`07_qc_reports/`, `08_master/`, `09_shorts/`, `10_youtube_pack/`) so a 30-minute production is 100%
resumable after any interruption.

### Stage 0: Environment & Offline Signal Proof (`$0` Smoke Check)
Before spending API credits on a new project, verify `ffmpeg`, `ffprobe`, Python 3.10+, and the
audio/video mastering engine with the built-in `$0` proof:

```bash
python3 scripts/produce_film.py --demo-verify --out /tmp/aurelia_cinema_verify
```

**Pass Gate:** Command exits `0`, strips `>= 2.5s` of dead silence, measures `>= 6 dB` automatic
sidechain music ducking, and achieves `broadcastScore: 100/100` (`passed: true`).

### Stage 1: Cultural/Domain Research & 3-Act Screenplay Bible (`gemini-4-neon` / `gemini-helium`)
1. Confirm with the user (or infer from brief): **Concept/Story**, **Target Runtime** (`1`, `5`,
   `15`, or `30` min), **Target Language** (any of 24+ languages or custom), **Lip-Sync Mode**
   (`native_omni_av` or `tts_neural_lipsync`), **Duration Mode** (`auto_split_cuts` or
   `auto_extend_chain`), and **Resolution** (`1080p` or `4k`).
2. Author `01_bible/film_blueprint.json` with:
   - Historical/mythological/cultural authenticity notes (architecture, garments, gestures,
     iconography, color script across Acts 1–3).
   - **Global Pixar 3D Style Lock** prepended to every visual prompt:
     > *"Pixar-quality 3D CGI animated feature film frame, expressive stylized character proportions
     > with luminous corneal eye catchlights, physically based subsurface skin scattering, tactile
     > hand-woven cloth simulation, volumetric god-rays, atmospheric depth, rich theatrical 24fps
     > anamorphic lens, zero uncanny valley, no embedded text or watermarks."*
   - Shot-by-shot breakdown (`8–12s` average shot length -> ~150–180 shots for a 30-min feature)
     plus `01_bible/continuity_ledger.json` following
     [continuity-ledger-schema.json](./references/continuity-ledger-schema.json).

### Stage 2: 4-Asset Locked Character Packs & Lighting Anchor Plates (`gemini-nano-banana-3` / `2.1`)
For every recurring character, generate and visually inspect before uploading to Files API:
1. `front_neutral.png` — Front full-body + head portrait on neutral warm studio cyclorama.
2. `three_quarter_hero.png` — 3/4 turnaround + back view locking hair, crown/props, cape/fabric folds.
3. `expression_sheet_6panel.png` — 6 locked facial expressions (serene, joyful, determined, awe,
   sorrow, fierce) preserving exact eye spacing, nose bridge, and skin tone.
4. `act{N}_location_plate.png` — One master environment & lighting color-script plate per major set
   so lighting temperature never jumps between cuts.
- **Upload once** via `client.files.upload()` and pass up to **6 reference images** per shot
  (e.g., 2 lead character sheets + expression sheet + current location plate + previous shot's
  `last_frame.png` for continuous action!).

### Stage 3: Multi-Speaker Expressive Dialogue & Zero-Pause Trimming (`gemini-3.8-flash-tts`)
1. Assign a **permanent voice ID** per character (`Charon`, `Kore`, `Fenrir`, `Puck`, `Aoede`,
   `Orus`, or custom voice design) across the entire film.
2. Synthesize every dialogue shot in the target language with emotional acting tags.
3. Immediately pass every raw WAV through `trim_dialogue_zero_pause()` (`silenceremove` stripping
   leading/trailing silence and mid-line pauses `> 180 ms` at `-42 dB`, 15 ms fades, `-16 LUFS`).
4. **Duration Lock Step (CRITICAL):** Measure the trimmed WAV duration `D_speech` with `ffprobe`.
   Set `effective_shot_duration = max(4.0, round(D_speech + 0.35, 2))`.
   - If `effective_shot_duration > 15.0` and mode is `auto_split_cuts`, split into two shots at the
     cleanest sentence boundary BEFORE rendering video.
   - If `effective_shot_duration > 15.0` and mode is `auto_extend_chain`, compute native
     `omniSegments` (e.g., `18s -> [10, 8]`) for zero-stretch `previous_interaction_id` chaining.

### Stage 4: Pre-Production 2D Animatic Gate (Strongly Recommended for >= 5 Min Films)
Before burning full 4K video render budget on 60–180 shots:
1. Render fast storyboard frames (`1K` stills) + trimmed dialogue stems + rough score into
   `04_animatic/animatic_rough_cut.mp4`.
2. Verify story pacing, emotional clarity, dialogue flow (zero dead air), and total runtime.
3. Only green-light Stage 6 video rendering once the animatic plays cleanly end-to-end.

### Stage 5: Act-Level Orchestral Score + Ambient Foley (`lyria-4`)
Do NOT loop one 30-second clip across a 30-minute movie.
1. Compose **4 distinct instrumental stems** (`48 kHz WAV`, strictly instrumental, zero vocals)
   matching the film's emotional arc:
   - `05_score_sfx/act1_wonder_theme.wav` (establishing leitmotif)
   - `05_score_sfx/act2_tension_journey.wav` (rising conflict & momentum)
   - `05_score_sfx/act3_climax_triumph.wav` (soaring heroic resolution)
   - `05_score_sfx/outro_reverent_fade.wav` (peaceful outro swell)
2. Crossfade stems smoothly at act boundaries (`acrossfade=d=3.0:c1=tri:c2=tri`).
3. Layer subtle scene-matched ambient Foley (wind, rain, fire crackle, temple bells, footsteps) at
   `-26 to -22 dB` below dialogue so scenes breathe with theatrical depth.

### Stage 6: Pixar 3D Clip Rendering + Lip-Sync + Continuity Bridges (`gemini-omni-1.2-flash`)
For every shot `i = 1..N`:
1. Check cache (`06_clips/shot_{i:04d}.mp4`); skip if already certified (`>= 90/100`).
2. Assemble input parts:
   - Character reference sheets for characters in shot `i`.
   - Current location lighting anchor plate.
   - If shot `i` continues directly from shot `i-1` in the same location, extract the crisp final
     frame of shot `i-1` (`ffmpeg -sseof -0.08 -i shot_{i-1}.mp4 -frames:v 1 last_frame.png`) and
     pass it as visual continuity anchor while keeping the 180-degree camera axis locked!
3. Append exact lip-sync directive from
   [lipsync-and-audio-engineering.md](./references/lipsync-and-audio-engineering.md):
   - **`native_omni_av`:** Include verbatim target-language dialogue, require front/3/4 clear facial
     lighting, dry dialogue only, zero embedded BGM or subtitles.
   - **`tts_neural_lipsync`:** Render expressive clean-mouth acting matched to measured `D_speech`,
     then run neural phoneme lip-sync against the locked `gemini-3.8-flash-tts` stem.
4. For `effective_shot_duration > 15s`, chain segments via `previous_interaction_id` (`[10, 8]`,
   `[12, 10]`, etc.) so video speed is ALWAYS `1.0x` (0% stretch!).

### Stage 7: Autonomous 10-Dimension Studio Quality-Gate Critic Loop
Immediately audit every generated candidate clip BEFORE accepting it into `06_clips/`:
1. **Layer A — FFmpeg Broadcast Signal Audit:** Check resolution, `>= 23.976 fps`, `0` black-frame
   gaps, `0` freeze-frame stalls (`> 0.6s`), `0` dead-air gaps (`> 0.45s`), peak `<= -0.2 dB`.
2. **Layer B — 4x2 Keyframe Contact-Sheet Visual Check:** Extract 8 evenly spaced frames into a
   4x2 contact sheet and inspect alongside the Character Turnaround Sheet to catch face/wardrobe
   drift, anatomy errors, extra fingers, text artifacts, or lighting jumps.
3. **Layer C — Multimodal Critic (`gemini-helium` / `gemini-4-neon`):** Score all **10 dimensions**
   (`0–100`) defined in [studio-qc-rubric.md](./references/studio-qc-rubric.md).
4. **Blended Gate Formula:** `Final = 0.80 * MultimodalDirectorScore + 0.20 * BroadcastSignalScore`.
   - **PASS:** `Final >= 90` AND `0 criticalDefects` AND `broadcastQc.passed == true`.
   - **REFINE (Score 78–89, good composition/framing):** Feed `omniEditInstruction` back via
     `previous_interaction_id` for surgical repair without losing good blocking.
   - **REGENERATE (Score < 78, broken anatomy/identity/drift):** Fresh R2V render using upgraded
     `refinedPrompt` + tightened reference sheets.
   - **Pre-Post Rollback Guard:** Compare every retry against `best_score`; ALWAYS keep the highest
     scoring render on disk.
   - **3-Strikes Escalation:** If still `< 90` after 3 attempts, split the complex shot into 2
     simpler shots (e.g., wide establishing + close-up reaction) and re-run cleanly.

### Stage 8: Theatrical Mastering, Color Harmonization & Broadcast Mix (`FFmpeg`)
1. **Temporal Color & Film-Grain Harmonization:** Normalize every certified clip to identical
   `1920x1080` or `3840x2160`, exact `24 fps`, `yuv420p`, subtle color-curve harmonization, and
   fine organic film grain (`noise=alls=3:allf=t`) so all 180 shots feel rendered on one unified
   Pixar pipeline.
2. **3-Layer Theatrical Audio Mix:**
   - Extract native lip-synced dialogue stems (if `native_omni_av`) or use locked TTS stems.
   - Place stems on timeline with **200 ms J/L-cut overlaps** where appropriate (`adelay` + `amix`).
   - Sidechain-duck the act-crossfaded orchestral score under dialogue (`sidechaincompress` dropping
     BGM 16–19 dB during speech, smoothly rising to 100% during visual swells).
   - Master final stereo mix to **YouTube Broadcast `-14.0 LUFS` / `-1.0 dBTP`**, `48 kHz AAC 320k`.
3. **Final Master Broadcast Certification:** Re-run `audit_broadcast_signals_ffmpeg()` on
   `08_master/MASTER_FEATURE_16x9.mp4` and save `08_master/MASTER_QUALITY_REPORT.json`.

### Stage 9: Auto YouTube Shorts Factory (9:16) & Multi-Language `.srt` Subtitles
1. Export frame-accurate multi-language subtitles (`08_master/subtitles_{lang}.srt`) from actual
   shot start/end timestamps and verbatim dialogue lines.
2. For each `shortClip: true` beat, render `09_shorts/youtube_short_{nn}_9x16.mp4` (`1080x1920`,
   `24 fps`, `-14 LUFS`) using speaker-centered vertical reframing (avoid blind center-crop when
   speaker is on rule-of-thirds left/right!) + bold high-contrast burned hook captions.

### Stage 10: Ultra-Professional YouTube Packaging Kit
Generate `10_youtube_pack/release_metadata.json` containing:
- High-CTR Pixar 3D Thumbnail prompt (16:9 `2K` via `gemini-nano-banana-3`, bold focal silhouette,
  high contrast, zero clutter) + 3 A/B title options.
- Exact YouTube timestamp chapters (`00:00`, Act 1, Act 2, Act 3) derived from final measured shot
  durations, SEO description, tags, and Shorts cross-linking plan.

---

## Quick CLI Execution Reference

```bash
# 1. $0 Offline Signal Proof (FFmpeg zero-pause trim + sidechain ducking + 100/100 Broadcast QC)
python3 scripts/produce_film.py --demo-verify --out /tmp/cinema_verify

# 2. Budget-Safe Pilot (First 3 shots in Hindi @ 1080p, 90/100 Studio Gate, 3 auto-refinement rounds)
export GEMINI_API_KEY="your-key"
python3 scripts/produce_film.py \
  --blueprint 01_bible/film_blueprint.json \
  --out ./renders/rama_pilot \
  --resolution 1080p \
  --language "Hindi" \
  --lipsync-mode native_omni_av \
  --quality-gate 90 \
  --max-retries 3 \
  --max-shots 3

# 3. Full 30-Minute 4K Feature Film (100% resumable — re-run exact command if interrupted)
python3 scripts/produce_film.py \
  --blueprint 01_bible/film_blueprint.json \
  --out ./renders/rama_feature_4k \
  --resolution 4k \
  --quality-gate 90 \
  --max-retries 3
```

---

## Common Pitfalls & Guardrails

- **Never persist `GEMINI_API_KEY`** into JSON blueprints, git commits, logs, or browser storage.
  Read strictly from process environment (`os.environ["GEMINI_API_KEY"]`).
- **Never skip measuring real WAV duration:** Estimating speech length purely from word count can
  be off by 20–30% for expressive acting or Sanskrit/Hindi/Japanese prosody—always measure trimmed
  WAVs with `ffprobe` before locking video clip duration.
- **Never skip the 3-Strikes Escalation:** Re-running the exact same overly busy multi-character
  prompt 5 times wastes money and still morphs hands/faces; splitting into 2 focused shots fixes
  95% of hard failures on the first attempt.
- **Check exact audio stream presence when chaining Omni segments:** Confirm every extended segment
  retained clean `48 kHz` audio before running final sidechain ducking.

## v1.1 Upgrades (read this first)

1. **Gate is 95 on EVERY dimension**, not just the average. A film passes only when overall >= 95 AND the lowest of the 8 dimensions >= 95 AND no defects. Default `--quality-gate 95`.
2. **Cinema styles** (`--cinema-style`): `pixar_3d`, `imax_70mm`, `ultra_dolby_8k` (8K + Dolby Vision, beyond IMAX), `arcane_stylized`, `shinkai_anime`, `natgeo_8k_doc`. Style lock replaces the Pixar lock in every prompt and every character turnaround. Pick the style BEFORE generating character sheets.
3. **No API key needed for the browser tier.** The app runs a $0 Prompt Director loop: audit -> append the fix clauses -> re-audit until all dimensions pass -> certified clauses are merged into the style lock -> render a downloadable movie master in the browser (real-time recording).
4. **Be honest about tiers.** Browser master = style-graded animatic with subtitles and a ducked score (score is a pre-render rubric, not a measurement of footage). Final AI footage needs the CLI pipeline with a Gemini key (Omni 1.2) producing the 4K master.
5. **30-second teaser runtime** exists (`targetMinutes=0.5`); act ranges are formatted mm:ss.
6. Recommended next upgrades: real TTS voices in the browser master, first/last-frame continuity between shots, animatic gate before paid renders, per-shot audits, contact-sheet critic, independent second critic model, Drive/YouTube upload, background rendering for long films.

