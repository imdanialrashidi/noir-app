---
name: design-and-inspect-ui
description: Create or refine product interfaces and inspect rendered interactions, responsiveness, accessibility and visual quality, across locales and writing directions.
---

# Design around a task

Find the primary decision, real content, target device and product identity. Inspect existing tokens, components and reference screens. Preserve approved choices. For a new visual direction, compare two plausible compositions against the same content and choose for hierarchy and usability. Define a focal point, a type scale, spacing rhythm and one distinguishing detail tied to the product. Translate these into reusable tokens. Respect a design-only boundary.

Build an actual path with realistic labels, long values, sparse data and a recoverable failure. Make control semantics, keyboard order, visible focus, contrast and reduced motion intentional. Resolve language, base direction, units, currency and calendar from the target surface, explicit requirements and locale configuration independently. Keep the existing locale when the prompt uses another language. Preserve translation keys and customer data. Ask only if the choice materially changes the outcome and the project gives no answer.

Use semantic language and direction attributes, logical CSS and isolation for mixed-direction user content. Check font coverage, selection, text overflow and identifiers in context. For a locale switch, verify both directions, state retention and a fresh reload where supported. Exercise existing supported variants only. Do not introduce a locale switch merely to test one.

## Inspect the render

Use the project's browser tests or an available browser. Start with isolated fixtures and an allowed local target. Inspect a narrow and a wide viewport and the awkward width between layout changes. Test keyboard traversal and the primary action, then verify its durable effect. Check console, failed requests, clipping, horizontal overflow, touch targets, text wrapping and image loading. Use role-based locators and wait for meaningful state.

Actually view the captures at display size. Check the first fixation, reading order, density, alignment, typography, imagery, empty areas and visual feedback. Reproduce the biggest defect and re-capture after the fix. Keep locale, viewport, fonts, data and animation timing fixed for comparisons. A screenshot file alone proves no inspection.

For a major visual redesign when delegation is permitted, ask experience_reviewer to assess the brief and raw captures independently. Wait and reconcile evidence. For alternatives, hide author and order, allow ties and reject broken journeys before comparing taste. If rendering, image input or a state is unavailable, state which judgments remain open. Never claim accessibility conformance from an automated check alone.

When comparing renders with different content, separate information completeness from layout. A missing address may affect usefulness, but it also frees space. Hold visual judgments affected by that difference open until both versions display the same fixture. Record which comparisons were confounded.

For data-heavy screens, name the value users must find first. At actual size, check whether a reader can distinguish it from nearby values without relying on color. Test whether a long label can still be paired with the right value across the widest layout. If decorative elements compete with critical information, adjust emphasis and compare the renders again.
