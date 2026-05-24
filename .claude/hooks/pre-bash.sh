#!/usr/bin/env bash
# PreToolUse(Bash) hook — 위험 명령 차단

TOOL_INPUT="$1"
CMD=$(echo "$TOOL_INPUT" | python3 -c "import json,sys; print(json.load(sys.stdin).get('command',''))" 2>/dev/null)

# rm -rf 차단 (단, /tmp 는 허용)
if echo "$CMD" | grep -qE "rm\s+-[a-z]*r[a-z]*f|rm\s+-[a-z]*f[a-z]*r"; then
  if ! echo "$CMD" | grep -q "/tmp"; then
    echo "[hook] 🚫 위험: rm -rf 감지 — 실행 차단됨. 삭제 대상을 직접 확인하세요." >&2
    exit 2
  fi
fi

# git reset --hard 차단
if echo "$CMD" | grep -qE "git\s+reset\s+--hard"; then
  echo "[hook] 🚫 위험: git reset --hard 감지 — 실행 차단됨. 정말 필요하면 직접 터미널에서 실행하세요." >&2
  exit 2
fi

# git push --force 차단
if echo "$CMD" | grep -qE "git\s+push\s+.*--force|git\s+push\s+.*-f(\s|$)"; then
  echo "[hook] 🚫 위험: git push --force 감지 — 실행 차단됨." >&2
  exit 2
fi
