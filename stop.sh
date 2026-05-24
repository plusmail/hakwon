#!/usr/bin/env bash
# 학원 관리 시스템 - 종료 스크립트

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PID_DIR="$SCRIPT_DIR/.pids"

GREEN='\033[0;32m'; YELLOW='\033[1;33m'; NC='\033[0m'
info() { echo -e "${GREEN}[INFO]${NC}  $1"; }
warn() { echo -e "${YELLOW}[WARN]${NC}  $1"; }

stop_process() {
  local name="$1"
  local pid_file="$2"

  if [ -f "$pid_file" ]; then
    local pid
    pid=$(cat "$pid_file")
    if kill -0 "$pid" 2>/dev/null; then
      kill "$pid"
      # 종료 대기 (최대 5초)
      for i in $(seq 1 10); do
        kill -0 "$pid" 2>/dev/null || break
        sleep 0.5
      done
      if kill -0 "$pid" 2>/dev/null; then
        kill -9 "$pid" 2>/dev/null
        warn "$name 강제 종료됨 (PID: $pid)"
      else
        info "$name 종료됨 (PID: $pid)"
      fi
    else
      warn "$name 프로세스를 찾을 수 없습니다. (PID: $pid)"
    fi
    rm -f "$pid_file"
  else
    warn "$name PID 파일이 없습니다. (이미 종료되었거나 start.sh로 시작되지 않음)"
  fi
}

stop_process "서버" "$PID_DIR/server.pid"
stop_process "클라이언트" "$PID_DIR/client.pid"

# 혹시 남아있는 관련 프로세스 정리
pkill -f "vite" 2>/dev/null && info "남은 Vite 프로세스 정리됨" || true
pkill -f "hakwon/server/src/index.js" 2>/dev/null && info "남은 서버 프로세스 정리됨" || true

info "모든 프로세스가 종료되었습니다."
