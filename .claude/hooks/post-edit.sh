#!/usr/bin/env bash
# PostToolUse(Edit/Write) hook — 서버 자동 재시작 + Prisma 마이그레이션 알림

TOOL_INPUT="$1"
FILE=$(echo "$TOOL_INPUT" | python3 -c "import json,sys; print(json.load(sys.stdin).get('file_path',''))" 2>/dev/null)

PROJECT="/home/work/Developer/hakwon"
PID_FILE="$PROJECT/.pids/server.pid"
LOG_FILE="$PROJECT/.logs/server.log"

# ── ① server/src/ 파일 변경 → 서버 자동 재시작 ──────────────────
if echo "$FILE" | grep -q "$PROJECT/server/src/"; then
  OLD_PID=$(cat "$PID_FILE" 2>/dev/null)
  if [ -n "$OLD_PID" ] && kill -0 "$OLD_PID" 2>/dev/null; then
    kill "$OLD_PID" 2>/dev/null
    sleep 1
  fi
  cd "$PROJECT/server" && nohup node src/index.js >> "$LOG_FILE" 2>&1 &
  echo $! > "$PID_FILE"
  echo "[hook] 서버 재시작 완료 (PID: $(cat "$PID_FILE")) — $FILE" >&2
fi

# ── ② schema.prisma 변경 → 마이그레이션 알림 ─────────────────────
if echo "$FILE" | grep -q "schema\.prisma"; then
  echo "[hook] ⚠️  schema.prisma 변경 감지 — 마이그레이션 필요: npx prisma migrate dev" >&2
fi
