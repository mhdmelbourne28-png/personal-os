# Aurelia 3D Cinema Studio — 10-Dimension Quality-Gate Rubric & Repair Playbook

Use this rubric during **Stage 7 (Autonomous Studio Quality-Gate Critic Loop)** to score every
rendered clip (`0–100`) before accepting it into the master feature timeline.

---

## 1. The 10 Studio Certification Dimensions (0–100 Each)

| # | Dimension | Benchmark Anchor | Pass Floor | Instant Auto-Reject Defect |
|---|---|---|---:|---|
| 1 | **Character Identity Consistency** | VBench Subject Consistency + Turnaround Pack | >= 90 | Face proportions, eye color, hair/crown, or outfit morphs away from reference sheet. |
| 2 | **Pixar 3D Look-Dev & Lighting** | VBench Imaging + Aesthetic Quality | >= 90 | Flat plastic shading, dead eyes (no corneal catchlight), uncanny valley skin, or blurry textures. |
| 3 | **Motion Physics & Anatomy** | VBench Motion Smoothness + Dynamic Degree | >= 88 | Extra/melting fingers, rubber limbs, warped weapons/props, object teleportation, or temporal flicker. |
| 4 | **Cinematography & Framing** | Theatrical 24fps Anamorphic Standard | >= 88 | Unmotivated camera jitter, awkward head cropping, horizon tilt, or muddy depth-of-field. |
| 5 | **Emotional Acting & Eye-Line** | Feature Animation Directing | >= 88 | Blank stare, stiff robotic gestures, misaligned eye-line between speakers, or wrong emotion for line. |
| 6 | **Lip-Sync & Phoneme Accuracy** | SyncNet (`LSE-C >= 7.0`, `LSE-D <= 8.5`) | >= 92 | Closed mouth during speech, flapping jaw unrelated to syllables, or audio/video desync > 60 ms. |
| 7 | **Cross-Shot Continuity & 180° Axis** | Continuity Ledger (`continuity_ledger.json`) | >= 88 | Character flips screen-left/right unexpectedly, prop switches hands, or key-light angle jumps wildly. |
| 8 | **Zero-Pause Audio Cadence** | Broadcast Pacing Audit | >= 92 | Dead silence > 0.45 s at clip start, clip end, or awkward mid-sentence stall. |
| 9 | **BGM & Soundstage Headroom** | EBU R128 / YouTube `-14 LUFS` | >= 90 | Baked-in muddy music clashing with dialogue, clipped peaks (> -0.2 dB), or harsh mic hiss. |
| 10 | **YouTube Stop-Scroll Retention** | Ultra-Pro Channel Hook Standard | >= 88 | Visually static 4+ second stretch, low contrast silhouette, or unreadable foreground vs background. |

---

## 2. Composite Certification Formula

```text
BlendedScore = round(0.80 * MultimodalDirectorScore + 0.20 * FFmpegBroadcastSignalScore)
```

A shot is **CERTIFIED (`passedStudioGate = true`)** ONLY when ALL 4 conditions hold:
1. `BlendedScore >= passThreshold` (default **90/100**; raise to **93/100** for trailers/Act 3 climax).
2. `criticalDefects.length == 0`.
3. `broadcastQc.passed == true` (`0` black-frame gaps, `0` freeze stalls > 0.6s, `>= 23.0 fps`, `>= 1280x720`, clean audio stream when dialogue exists).
4. No single dimension in the 10-dimension table scores below **80**.

---

## 3. Three-Layer Inspection Protocol (Run Every Attempt)

### Layer A — Objective FFmpeg Signal Audit (Fast, Deterministic)
Extract telemetry with `ffprobe` + `blackdetect` + `freezedetect` + `silencedetect` + `volumedetect`.
Any black gap, freeze stall > 0.6s, or dead silence > 0.45s automatically penalizes `broadcastScore`
and injects `[Broadcast QC]` defects into the critic prompt.

### Layer B — 4x2 Uniform Contact-Sheet Inspection (Catches Micro-Morphs)
Before trusting a video summary alone, extract 8 evenly spaced frames into a single 4x2 grid and
compare directly beside the character turnaround sheet:

```bash
ffmpeg -y -i candidate.mp4 \
  -vf "fps=8/$(ffprobe -v error -show_entries format=duration -of csv=p=0 candidate.mp4),scale=480:-1,tile=4x2" \
  -frames:v 1 contact_sheet_4x2.jpg
```

Inspect across panels 1 -> 8 for:
- Does eyebrow/nose/jaw geometry stay locked from frame 1 to frame 8?
- Do hands keep 5 clean fingers on every frame?
- Does jewelry/crown/garment pattern remain stable without shimmering?
- Are there ZERO accidental text characters, gibberish runes, or watermarks?

### Layer C — Multimodal Director Critic (`gemini-helium` or `gemini-4-neon`)
Upload both the candidate MP4 and `contact_sheet_4x2.jpg` + the character turnaround reference sheet.
Require strict JSON output containing:
- `overallScore` (0–100)
- `dimensions` (all 10 scores)
- `criticalDefects` (list of exact frame timestamps & flaws)
- `actionableCorrections` (concrete director notes)
- `omniEditInstruction` (surgical single-turn fix when composition is already strong)
- `refinedPrompt` (complete rewritten prompt for full R2V regeneration)

---

## 4. Decision Tree & Pre-Post Rollback Guard

```text
Round r (1..max_retries):
  1. Generate candidate_r.mp4
  2. Score candidate_r.mp4 -> score_r
  3. ROLLBACK GUARD:
       if score_r > best_score:
           best_score = score_r
           best_candidate = candidate_r.mp4
  4. If passedStudioGate == true:
       ACCEPT best_candidate -> break
  5. Else if score_r >= 78 AND framing/blocking is strong AND omniEditInstruction non-empty:
       Next round = Targeted turn-by-turn edit via previous_interaction_id (preserves good camera & acting!)
  6. Else (score_r < 78 OR anatomy/identity drift OR morphing):
       Next round = Fresh full R2V generation using refinedPrompt + full 4-asset Character Pack
  7. 3-STRIKES ESCALATION:
       If round == max_retries AND best_score < passThreshold:
         Do NOT keep burning retries on an over-crowded prompt!
         Split the shot in blueprint into 2 simpler beats:
           - Beat A: Clean establishing / medium action (<= 6s, max 2 characters)
           - Beat B: Tight emotional close-up with crystal-clear lip-sync (<= 6s, 1 speaker)
         Render & certify Beat A and Beat B independently.
```

---

## 5. Surgical Repair Cookbook (Defect -> Exact Fix)

| Detected Defect | Best Fix Path | Exact Prompt / Pipeline Repair |
|---|---|---|
| Subtle lighting mismatch or dull eyes | Targeted `previous_interaction_id` edit | *"Keep exact camera and animation; add crisp warm corneal eye catchlights, subtle rim light separating hair/shoulders from background, and richer subsurface skin glow."* |
| Character face/costume drifts mid-clip | Full R2V regeneration | Re-attach BOTH `front_neutral.png` AND `three_quarter_hero.png`, remove extra background characters, shorten camera movement to slow dolly-in (`<= 8s`). |
| Hand/finger or prop morphing | Full R2V regeneration | Replace rapid hand-waving with grounded deliberate gesture; specify exact prop grip (`right hand firmly holding golden bow staff, five clean fingers visible`). |
| Mouth doesn't match target language | Switch shot to tight 3/4 medium close-up | Keep speaking face filling >= 22% of frame width, unobstructed by hair/shadows, reduce simultaneous action, enforce verbatim target-language phonetic line. |
| Freeze stall at end of clip | Trim & re-time (`silenceremove` + exact duration) | Trim dead tail frames or shorten shot `durationSeconds` to match `D_speech + 0.35s` so cut lands right on emotional beat. |
| Unwanted embedded text/subtitles | Full R2V regeneration | Explicitly add negative directive: *"Zero on-screen text, zero captions, zero logos, zero floating letters."* |


## v1.1 Gate
Pass = overall >= 95 AND min(dimension) >= 95 AND zero critical defects AND broadcast QC passed. Judge style fidelity against the chosen `--cinema-style`, not Pixar by default.
