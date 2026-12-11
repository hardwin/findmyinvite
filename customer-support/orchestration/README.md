# Sales and service orchestration

Live chat orchestration is LangGraph (`hermes/plugin/fmi_support/graph.py`).
Hermes only admits the WhatsApp turn, stores history, and delivers bubbles.
The graph is listener → sales → reviewer, with one optional rewrite.
See [WORKFLOWS.md](../docs/WORKFLOWS.md).
Prices come from video_templates. Customer claims and operator-verified facts
are separate. No payment provider, production engine or automatic team notification
is implemented. Extend from fixture-based tests instead of adding model promises.
