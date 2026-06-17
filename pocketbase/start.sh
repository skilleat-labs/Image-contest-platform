#!/bin/sh
set -e

ADMIN_EMAIL="${PB_ADMIN_EMAIL:-admin@kmi.com}"
ADMIN_PASS="${PB_ADMIN_PASSWORD:-admin1234}"

# 슈퍼유저가 없을 때만 생성 (이미 있으면 무시)
/pb/pocketbase superuser upsert "$ADMIN_EMAIL" "$ADMIN_PASS" --dir=/pb/pb_data 2>/dev/null || true

exec /pb/pocketbase serve --http=0.0.0.0:8090 --dir=/pb/pb_data
