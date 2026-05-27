#!/usr/bin/env bash
# 학원 관리 시스템 - 시작 스크립트
set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PID_DIR="$SCRIPT_DIR/.pids"
LOG_DIR="$SCRIPT_DIR/.logs"

GREEN='\033[0;32m'; YELLOW='\033[1;33m'; RED='\033[0;31m'; NC='\033[0m'
info()  { echo -e "${GREEN}[INFO]${NC}  $1"; }
warn()  { echo -e "${YELLOW}[WARN]${NC}  $1"; }
error() { echo -e "${RED}[ERROR]${NC} $1"; exit 1; }

mkdir -p "$PID_DIR" "$LOG_DIR"

SERVER_PID_FILE="$PID_DIR/server.pid"
CLIENT_PID_FILE="$PID_DIR/client.pid"
SERVER_LOG="$LOG_DIR/server.log"
CLIENT_LOG="$LOG_DIR/client.log"

# 이미 실행 중인지 확인
if [ -f "$SERVER_PID_FILE" ] && kill -0 "$(cat "$SERVER_PID_FILE")" 2>/dev/null; then
  warn "서버가 이미 실행 중입니다. (PID: $(cat "$SERVER_PID_FILE"))"
else
  # 서버 시작
  info "서버 시작 중... (포트 4000)"
  cd "$SCRIPT_DIR/server"
  nohup node src/index.js > "$SERVER_LOG" 2>&1 &
  echo $! > "$SERVER_PID_FILE"
  info "서버 PID: $(cat "$SERVER_PID_FILE")  |  로그: $SERVER_LOG"
fi

if [ -f "$CLIENT_PID_FILE" ] && kill -0 "$(cat "$CLIENT_PID_FILE")" 2>/dev/null; then
  warn "클라이언트가 이미 실행 중입니다. (PID: $(cat "$CLIENT_PID_FILE"))"
else
  # 클라이언트 시작
  info "클라이언트 시작 중... (포트 5173)"
  cd "$SCRIPT_DIR/client"
  nohup npx vite > "$CLIENT_LOG" 2>&1 &
  echo $! > "$CLIENT_PID_FILE"
  info "클라이언트 PID: $(cat "$CLIENT_PID_FILE")  |  로그: $CLIENT_LOG"
fi

# 서버 기동 대기
info "서버 응답 대기 중..."
for i in $(seq 1 20); do
  if curl -s http://localhost:4000 > /dev/null 2>&1; then
    break
  fi
  sleep 0.5
done

LAN_IP=$(ip route get 1 2>/dev/null | awk '{for(i=1;i<=NF;i++) if($i=="src") print $(i+1)}' | head -1)

echo ""
info "=============================="
info "  실행 중!"
info "=============================="
info "  로컬:       http://localhost:5173"
if [ -n "$LAN_IP" ]; then
info "  외부(LAN):  http://${LAN_IP}:5173"
fi
info "  로그 확인: tail -f $LOG_DIR/server.log"
info "  종료:      ./stop.sh"
info "=============================="
