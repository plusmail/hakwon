#!/usr/bin/env bash
# 학원 관리 시스템 - 초기 환경 설정 스크립트
set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

GREEN='\033[0;32m'; YELLOW='\033[1;33m'; RED='\033[0;31m'; NC='\033[0m'
info()  { echo -e "${GREEN}[INFO]${NC}  $1"; }
warn()  { echo -e "${YELLOW}[WARN]${NC}  $1"; }
error() { echo -e "${RED}[ERROR]${NC} $1"; exit 1; }

# Node.js 버전 확인
info "Node.js 버전 확인..."
node_major=$(node -e "process.stdout.write(process.version.slice(1).split('.')[0])" 2>/dev/null) || error "Node.js가 설치되어 있지 않습니다."
if [ "$node_major" -lt 18 ]; then
  error "Node.js 18 이상이 필요합니다. 현재: $(node --version)"
fi
info "Node.js $(node --version) 확인됨"

# 서버 의존성 설치
info "서버 패키지 설치 중..."
cd "$SCRIPT_DIR/server"
npm install

# Prisma 클라이언트 생성
info "Prisma 클라이언트 생성 중..."
npx prisma generate

# DB 파일 위치 확인 및 마이그레이션
DB_PATH="$SCRIPT_DIR/server/prisma/dev.db"
if [ ! -f "$DB_PATH" ]; then
  info "데이터베이스 초기화 중..."
  npx prisma db push --skip-generate
  info "데이터베이스 생성 완료: $DB_PATH"
else
  info "기존 데이터베이스 감지됨: $DB_PATH"
  warn "스키마 변경사항을 적용하려면 'cd server && npx prisma db push' 를 실행하세요."
fi

# 클라이언트 의존성 설치
info "클라이언트 패키지 설치 중..."
cd "$SCRIPT_DIR/client"
npm install

info ""
info "=============================="
info "  설정 완료!"
info "=============================="
info "  시작: ./start.sh"
info "  종료: ./stop.sh"
info "=============================="
