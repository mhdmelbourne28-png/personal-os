# Multi-Language 100% Lip-Sync & Broadcast Audio Engineering Reference

This reference guarantees **zero audio/video stretch**, **zero awkward dead pauses**, **frame-locked
multi-language lip-sync (24+ languages)**, and **theatrical `-14.0 LUFS` YouTube mastering**.

---

## 1. Supported Languages & Speech-Rate Planning Table

Use these words-per-second (WPS) baselines ONLY during Stage 1 scripting. In Stage 3, ALWAYS
override with the **actual `ffprobe` measured WAV duration** after zero-pause trimming!

| Language | BCP-47 | Planning Rate | Script Notes |
|---|---|---:|---|
| English | `en-US` | 2.45 WPS | Natural cinematic cadence; avoid tongue-twister clusters |
| Hindi | `hi-IN` | 2.35 WPS | Write clean Devanagari script for highest lip-sync & TTS fidelity |
| Gujarati | `gu-IN` | 2.30 WPS | Write native Gujarati script for authentic vowel rounding |
| Sanskrit | `sa-IN` | 2.10 WPS | Deliberate rhythmic meter; allow ~0.35s resonance tail |
| Tamil | `ta-IN` | 2.25 WPS | Native Tamil script; keep phrases crisp (<= 22 words/cut) |
| Telugu | `te-IN` | 2.25 WPS | Native Telugu script; clear syllable separation |
| Marathi | `mr-IN` | 2.30 WPS | Native Devanagari script |
| Bengali | `bn-IN` | 2.30 WPS | Native Bengali script |
| Punjabi | `pa-IN` | 2.35 WPS | Gurmukhi script |
| Urdu | `ur-PK` | 2.30 WPS | Nastaliq/Urdu script |
| Spanish | `es-ES` | 2.60 WPS | Fast syllabic tempo; split long clauses across cuts |
| French | `fr-FR` | 2.50 WPS | Watch rounded front vowels (`u`, `eu`) in close-ups |
| German | `de-DE` | 2.25 WPS | Longer compound words -> ~2.25 WPS |
| Japanese | `ja-JP` | 4.20 chars/s | No spaces — measure by non-space character count / 4.2 |
| Korean | `ko-KR` | 2.25 WPS | Hangul script |
| Mandarin Chinese | `zh-CN` | 4.20 chars/s | Measure by non-space character count / 4.2 |
| Arabic | `ar-SA` | 2.20 WPS | Include diacritics (tashkeel) on rare classical names |
| Portuguese | `pt-BR` | 2.50 WPS | Natural Brazilian or European phrasing |
| Italian | `it-IT` | 2.55 WPS | Expressive vowel articulation |
| Russian | `ru-RU` | 2.25 WPS | Cyrillic script |
| Indonesian | `id-ID` | 2.40 WPS | Clear syllable cadence |
| Turkish | `tr-TR` | 2.30 WPS | Agglutinative words -> keep clauses concise |
| Vietnamese | `vi-VN` | 2.40 WPS | Preserve full tone diacritics |
| Thai | `th-TH` | 4.20 chars/s | Measure by non-space character count / 4.2 |
| Custom Language | `custom` | 2.35 WPS | Always write dialogue in the language's native script |

---

## 2. Zero-Stretch Duration Adjustment Math

Native `gemini-omni-1.2-flash` single-call segments run cleanly up to **15 seconds**.

Suppose a trimmed zero-pause dialogue stem measures **`D_speech` seconds** via `ffprobe`:
1. Compute `target_clip_sec = max(4.0, round(D_speech + 0.35, 2))` (0.35 s natural breath/reaction
   margin — ZERO dead silence, ZERO cut-off final syllables!).
2. If `target_clip_sec <= 15.0`:
   - Render one native segment of exact integer duration `ceil(target_clip_sec)` (`<= 15s`).
   - Trim any unused trailing visual frame cleanly at `target_clip_sec` (NEVER time-stretch!).
3. If `target_clip_sec > 15.0` (e.g., **17 seconds of dialogue**):
   - **Strategy A (`auto_split_cuts` — Pixar default):** Split the dialogue at the nearest sentence
     boundary into Shot `N.a` (`<= 11s`, e.g., hero speaking) and Shot `N.b` (`<= 11s`, e.g.,
     over-the-shoulder or close-up reaction cut). Better pacing + higher facial stability + 0% stretch!
   - **Strategy B (`auto_extend_chain` — continuous single take):** Partition `ceil(target_clip_sec)`
     into balanced native `<= 15s` chunks (e.g., `17s -> [9, 8]`, `24s -> [12, 12]`, `30s -> [12, 10, 8]`)
     and chain them via `previous_interaction_id` in `gemini-omni-1.2-flash`. Result plays at exact
     `1.000x` speed with **0% audio/video stretch**.

---

## 3. Two-Tier 100% Lip-Sync Architecture

### Tier 1: Unified Native Audio-Visual (`native_omni_av`) — Fastest Zero-Drift Lip-Sync
1. Pass verbatim dialogue in the target language's native script inside the `gemini-omni-1.2-flash`
   prompt with explicit framing & acoustic constraints:
   > *"100% frame-accurate native {LANGUAGE} lip-sync: keep the speaking character's face and mouth
   > clearly illuminated in front or 3/4 view with natural jaw, lip, and tongue articulation
   > synchronized precisely to every syllable of: {SPEAKER} speaks ({STYLE}): \"{TEXT}\". Clean dry
   > dialogue audio only, no background music, no sound effects drowning speech, no embedded text."*
2. Immediately extract the rendered dry dialogue stem from the certified MP4 so lips and voice stay
   100% locked when mixing the ducked orchestral score:
   ```bash
   ffmpeg -y -i shot_0001.mp4 -vn \
     -af "highpass=f=75,aresample=48000,aformat=channel_layouts=stereo,loudnorm=I=-16:TP=-1.5:LRA=11" \
     -c:a pcm_s16le shot_0001_native_lipsync.wav
   ```

### Tier 2: Locked Studio Voice + Neural Phoneme Lip-Sync (`tts_neural_lipsync`) — Best for 30-Min Features
When producing 120–180+ shots across a 30-minute film, native video generators can slightly vary a
character's vocal timbre from Shot 1 to Shot 140. To guarantee **100% identical voice actor identity**
throughout the full movie:
1. Synthesize every line with locked character voice IDs via `gemini-3.8-flash-tts` (Stage 3).
2. Run zero-pause trimming (`trim_dialogue_zero_pause`) to get exact `clean.wav` duration.
3. Generate expressive character acting video matched to exact `clean.wav` duration.
4. Run neural phoneme lip-sync (e.g., MuseTalk / LatentSync / Sync.so / LivePortrait-Audio) driven
   by `clean.wav`, and verify with SyncNet (`LSE-C >= 7.0`, `LSE-D <= 8.5`).

---

## 4. Exact FFmpeg Broadcast Audio & Mastering Recipes

### A. Zero-Pause Dialogue Trimmer (Removes Start/Mid/End Dead Air)
```bash
ffmpeg -y -i raw_dialogue.wav \
  -af "highpass=f=75,\
silenceremove=start_periods=1:start_duration=0.02:start_threshold=-42dB:\
stop_periods=-1:stop_duration=0.18:stop_threshold=-42dB:detection=peak,\
afade=t=in:st=0:d=0.015,\
areverse,afade=t=in:st=0:d=0.015,areverse,\
aresample=48000,aformat=channel_layouts=stereo,\
loudnorm=I=-16:TP=-1.5:LRA=11" \
  -c:a pcm_s16le -ar 48000 -ac 2 clean_dialogue.wav
```

### B. Seamless Act-Level Musical Score Crossfade (No Repetitive Looping)
```bash
ffmpeg -y -i act1_wonder.wav -i act2_conflict.wav -i act3_climax.wav -i outro_resolve.wav \
  -filter_complex "\
[0:a][1:a]acrossfade=d=3.0:c1=tri:c2=tri[a01];\
[a01][2:a]acrossfade=d=3.0:c1=tri:c2=tri[a012];\
[a012][3:a]acrossfade=d=3.0:c1=tri:c2=tri,aresample=48000,aformat=channel_layouts=stereo[score]" \
  -map "[score]" -c:a pcm_s16le full_orchestral_score.wav
```

### C. Theatrical Sidechain BGM Ducking + Ambience + YouTube `-14 LUFS` Master
- **Dialogue stem:** normalized to `-16 LUFS` (crystal clear foreground).
- **Orchestral BGM:** swells to `0.62` in music-only beats, automatically ducks **16–19 dB** under
  dialogue (`threshold=0.015`, `ratio=9`, `attack=110ms`, `release=580ms`, `knee=6`).
- **Ambient Foley bed:** gentle `-24 dB` room/world tone so silence never feels sterile.
- **Final Broadcast Master:** `loudnorm=I=-14:TP=-1.0:LRA=11` (exact YouTube target).

```bash
ffmpeg -y -i full_orchestral_score.wav -i master_dialogue.wav -i ambient_foley.wav \
  -filter_complex "\
[0:a]aresample=48000,aformat=channel_layouts=stereo,afade=t=in:st=0:d=0.8,\
afade=t=out:st=FADE_OUT_SEC:d=1.8,volume=0.62[bgm_bed];\
[1:a]aresample=48000,aformat=channel_layouts=stereo,asplit=2[dlg_mix][dlg_sc];\
[bgm_bed][dlg_sc]sidechaincompress=threshold=0.015:ratio=9:attack=110:release=580:makeup=1:knee=6[bgm_ducked];\
[2:a]aresample=48000,aformat=channel_layouts=stereo,volume=0.14[foley];\
[bgm_ducked][dlg_mix][foley]amix=inputs=3:duration=longest:dropout_transition=0:normalize=0,\
alimiter=limit=0.95,loudnorm=I=-14:TP=-1.0:LRA=11[master]" \
  -map "[master]" -c:a pcm_s16le master_audio_youtube.wav
```

### D. Temporal Color & Organic Film-Grain Harmonization (Unified Pixar Look Across All 180 Shots)
Apply gently to every normalized clip before final concat so color temperature and micro-texture
feel shot on one cohesive virtual camera:

```bash
ffmpeg -y -i raw_shot.mp4 -an \
  -vf "scale=3840:2160:force_original_aspect_ratio=increase:flags=lanczos,\
crop=3840:2160,fps=24,eq=contrast=1.03:saturation=1.05,\
noise=alls=3:allf=t,format=yuv420p" \
  -c:v libx264 -preset slow -crf 17 -movflags +faststart shot_norm.mp4
```
