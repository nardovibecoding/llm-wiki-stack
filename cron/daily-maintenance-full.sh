#!/bin/bash
# Daily memory/wiki maintenance.
# Public template default is report-only. Write-capable LLM automation is opt-in.
set -euo pipefail

LOG="${LLM_WIKI_LOG:-/tmp/llm-wiki-maintenance.log}"
APPLY=false
[[ "${1:-}" == "--apply" || "${LLM_WIKI_APPLY:-0}" == "1" ]] && APPLY=true

log() { echo "[$(date '+%Y-%m-%d %H:%M:%S')] $*" | tee -a "$LOG"; }

log "START maintenance"

LLM_CLI="${LLM_WIKI_CLI:-}"
if [ -z "$LLM_CLI" ]; then
    log "SKIP: set LLM_WIKI_CLI to run optional LLM maintenance"
    log "DONE"
    exit 0
fi

if ! command -v "$LLM_CLI" &>/dev/null; then
    log "ERROR: LLM_WIKI_CLI not found: $LLM_CLI"
    exit 1
fi

if $APPLY; then
    log "APPLY mode: write-capable maintenance explicitly enabled"
    "$LLM_CLI" -p "Run wiki maintenance for this repository. Fix deterministic markdown issues only, then report changed files." \
        --output-format text \
        --allowedTools "Read,Write,Edit,Glob,Grep" \
        >> "$LOG" 2>&1 \
        || log "WARN: apply maintenance exited non-zero (check log above)"
else
    log "REPORT mode: inspecting only"
    "$LLM_CLI" -p "Run a read-only wiki maintenance review. Report broken links, stale files, missing frontmatter, and suggested fixes. Do not edit files." \
        --output-format text \
        --allowedTools "Read,Glob,Grep" \
        >> "$LOG" 2>&1 \
        || log "WARN: report maintenance exited non-zero (check log above)"
fi

log "DONE"
