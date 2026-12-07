# Video template development

Reusability is mandatory for video personalisation. Implement a customer workflow, fix or enhancement in the shared editor or service that owns it. Every current and future template offering that capability must inherit the change.

- Define each design’s fields, labels, step order and scene bindings in its versioned template definition. Use the shared video editor, form rules, validation, draft recovery and navigation.
- Author the creative brief on the template and its scenes. Use `artDirection` for a design-wide instruction. Use `photoSlots` for each scene’s studio reference, people, wardrobe and pose direction. Put new studio references in `public/assets/video-scenes/<design>/assets/ref-<scene>.<ext>` so both generation functions package them automatically. Existing character profiles can supply the same scene details. Both DIY and one-click prompts read this brief.
- Keep identity preparation, role assignment, scene generation, retries, preview loading, approval and export handoff in their shared services. Add reusable behavior there and describe each design’s differences in data. Keep approved masters and existing paid orders compatible.
- Cover changes to shared behavior with catalog-driven contract tests and representative end-to-end tests. Include a new template by registering its definition. An unfamiliar template ID must work through the same paths when it declares the same capabilities.
