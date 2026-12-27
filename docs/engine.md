# Mobile image pipeline

The source is [NOIR at 1f1c90c](https://github.com/imdanialrashidi/noir/tree/1f1c90c5a0f0026ebcbef6c1c3a7fdc148da3efb). The mobile library copies presets/library.json into src/library.json and joins the three Persian lines for each id from src/gui/guide.rs into src/guide.json. Preserve order when updating the library since mobile project records store indices. Append new looks and update the count assertions in the engine tests and comparison script. Confirm rights to distribute these assets with the owner before public release.

## Processing

Mobile ports src/settings.rs, src/analysis.rs and src/engine.rs. Scene statistics use up to 512 pixels on the long edge. Histogram percentiles, warm and green fractions, near-neutral channel imbalance and horizontal second differences inform recommendations and auto corrections. Adaptive mode attenuates vulnerable settings by each recipe's adaptive limit before intensity scaling. Natural Enhance adds 40% of automatic correction in this mode. Intensity preserves grade angles above zero. Manual offsets add last. Exposure is bounded to ±4 EV, grade angles to 0–360 degrees and other controls to ±100 or 0–100 as defined in src/engine.ts.

The renderer operates on browser-decoded sRGB canvases after framing. It uploads immutable input once, calculates an edge-aware neighborhood, applies exposure and vignette in linear light with shoulder compression, then adjusts encoded luma, cubic curves, eight HSL bands, three tonal grades, channel curves, glow, grain and linear luminance monochrome. Alpha passes through. Direct GLSL avoids baking spatial effects and nonlinear parameter scaling into fixed lookup tables. No LUT generation is needed. The returned surface is borrowed until the next render or invalidation. Invalidate after export or source mutation. The scalar fallback is synchronous and substantially slower.

Differences from desktop include browser color conversion and 8-bit storage, browser resizing before processing, mip levels for coarse detail, center of detail weighted by warm hues in place of face detection, and seed zero. Focus is approximate, particularly after cropping. CPU fallback uses a single coarse background for blur. Neither path attempts to identify people. Fine grain, noise and texture vary with preview scale.

## Reproduction

Run pnpm test. With Playwright browsers installed and the desktop CLI built locally, run each command from the repository root.

```sh
export NOIR_BIN=/path/to/noir/target/release/noir
node scripts/compare.mjs
node scripts/compare.mjs --webkit
node scripts/compare.mjs --cpu
```

The script verifies 21 distinct PNG encodings for the local photo and a synthetic ramp chart. With NOIR_BIN it decodes Rust PNGs and compares RGB values for Clean Portrait, Golden Hour and NOIR Signature in fixed mode at 100%, requiring mean absolute error below two 8-bit levels. Local captures go to .workflow/photos-*. With no CLI, only uniqueness and timing run.

On this Linux host at 420 × 279, photo mean errors across those looks stayed below 0.18 levels in Playwright Chromium, WebKit and the forced Chromium scalar path. Chart errors stayed below 0.29. A warm run of 32 NOIR Signature changes with a one-pixel GPU readback per change measured median / p95 times of 19.6 / 23.1 ms in Chromium, 4 / 5 ms in WebKit and 166 / 192 ms on the forced CPU path. These measure isolated rendering on a desktop host and exclude UI layout, final compositing and encoding. Phone performance, skin tones across complexions and full-resolution parity remain unverified.
