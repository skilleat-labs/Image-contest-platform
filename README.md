# AI 이미지 콘테스트 플랫폼

AI로 생성한 이미지를 업로드하고 하트 투표로 순위를 매기는 **교육용 콘테스트 플랫폼**입니다.
Next.js 14 + PocketBase 조합으로 관리자 설정 없이 빠르게 운영할 수 있으며, Docker 컨테이너로 로컬 실행과 Azure 클라우드 배포를 모두 지원합니다.

---

## 목차

1. [기능 소개](#기능-소개)
2. [기술 스택](#기술-스택)
3. [코드 구조](#코드-구조)
4. [아키텍처 상세](#아키텍처-상세)
5. [왜 컨테이너를 사용하는가?](#왜-컨테이너를-사용하는가)
6. [왜 볼륨을 사용하는가?](#왜-볼륨을-사용하는가)
7. [로컬 실행 방법](#로컬-실행-방법)
8. [Azure 배포 방법](#azure-배포-방법)
9. [환경 변수 정리](#환경-변수-정리)
10. [운영 중 알려진 이슈 및 해결](#운영-중-알려진-이슈-및-해결)
11. [향후 개선 방향](#향후-개선-방향)

---

## 기능 소개

| 기능 | 설명 |
|------|------|
| 콘테스트 방 생성/관리 | 관리자가 콘테스트 방을 생성하고 활성/비활성 전환 |
| 이니셜 기반 익명 입장 | 이름 대신 2~4자 이니셜로 참여 (DB 저장 없음) |
| 이미지 업로드 | JPG/PNG/WEBP, 최대 10MB, 브라우저 내 압축 후 전송 |
| 관리자 승인 | PocketBase 관리자 UI에서 이미지 승인/반려 |
| 하트 투표 | 인당 최대 2표, 취소 가능, 낙관적 UI 업데이트 |
| 랭킹 | 투표 수 기준 실시간 정렬, 🥇🥈🥉 뱃지 |
| 작품 상세 | 클릭 시 원본 이미지 + 사용한 AI 프롬프트 확인 |
| 본인 작품 수정/삭제 | IP 해시 + 이니셜로 소유자 식별 |

---

## 기술 스택

| 역할 | 기술 | 버전 |
|------|------|------|
| 프론트엔드 | Next.js App Router | 14.2.5 |
| 스타일 | Tailwind CSS | 3.4.x |
| 언어 | TypeScript | 5.x |
| 백엔드 + DB + 파일 | PocketBase | 0.39.4 |
| 컨테이너 런타임 | Docker / Docker Compose | - |
| 클라우드 | Azure Container Apps | - |
| 이미지 레지스트리 | Azure Container Registry | - |
| 파일 영구 저장 | Azure Files (SMB) | - |

---

## 코드 구조

```
kmi/
├── pocketbase/
│   ├── Dockerfile          # Alpine + PocketBase 바이너리 (arm64/amd64 자동 감지)
│   ├── start.sh            # 시작 시 슈퍼유저 자동 생성 후 서버 실행
│   └── pb_hooks/
│       └── main.pb.js      # DB 스키마 자동 생성 + 중복 투표 방지 서버 훅
│
├── frontend/
│   ├── Dockerfile          # Node 20 멀티스테이지 빌드 (standalone 출력)
│   ├── next.config.js      # standalone 모드, /pb/* 리버스 프록시
│   ├── tailwind.config.js
│   ├── tsconfig.json
│   ├── package.json
│   │
│   ├── app/
│   │   ├── layout.tsx                      # 전체 레이아웃 (헤더)
│   │   ├── globals.css                     # Tailwind + 공통 컴포넌트 클래스
│   │   ├── page.tsx                        # 홈: 콘테스트 목록
│   │   ├── admin/page.tsx                  # /admin → PocketBase 관리자 UI 리다이렉트
│   │   ├── api/ip/route.ts                 # 클라이언트 IP → base64 해시 반환
│   │   └── contests/[id]/
│   │       ├── page.tsx                    # 갤러리 + 투표 + 랭킹 + 수정/삭제
│   │       └── upload/page.tsx             # 이미지 업로드 폼 (클라이언트 압축 포함)
│   │
│   └── lib/
│       └── pocketbase.ts   # PocketBase 클라이언트 초기화 + 타입 + 헬퍼
│
├── azure/
│   └── container-apps.yml  # Azure Container Apps 배포 설정 템플릿
│
├── docker-compose.yml       # 로컬 개발 환경
├── ARCHITECTURE.md          # 아키텍처 상세 문서
├── .gitignore
└── README.md
```

### 핵심 파일별 역할

#### `pocketbase/start.sh`
컨테이너 시작 시 슈퍼유저를 자동으로 생성합니다. PocketBase v0.22+는 최초 로그인 시 시간 제한 토큰을 요구하므로, 환경 변수로 계정을 미리 생성해두는 방식을 사용합니다.

```sh
/pb/pocketbase superuser upsert "$ADMIN_EMAIL" "$ADMIN_PASS" --dir=/pb/pb_data 2>/dev/null || true
exec /pb/pocketbase serve --http=0.0.0.0:8090 --dir=/pb/pb_data
```

#### `pocketbase/pb_hooks/main.pb.js`
PocketBase JavaScript 훅으로 다음을 처리합니다:
- 앱 시작 시 `contests`, `images`, `votes` 컬렉션 자동 생성 (없을 경우)
- 이미지 업로드 시 `status = approved` 자동 설정
- 투표 생성 시 중복 투표 서버 레벨 차단

#### `frontend/lib/pocketbase.ts`
```typescript
// 브라우저: 같은 출처 /pb 프록시 경유 (CORS 없음)
// 서버(SSR): 내부 URL 직접 접근
const pbUrl =
  typeof window !== 'undefined'
    ? `${window.location.origin}/pb`
    : process.env.PB_INTERNAL_URL || 'http://pocketbase:8090';

// 이미지 파일은 직접 PocketBase URL 사용 (<img>는 CORS 미적용)
// 이유: Next.js 프록시가 대용량 파일을 중간에 잘라내는 버그 있음
export function getImageUrl(image: ContestImage): string {
  const base = process.env.NEXT_PUBLIC_PB_URL || '/pb';
  return `${base}/api/files/${collectionId}/${image.id}/${image.file}`;
}
```

---

## 아키텍처 상세

### 전체 흐름

```
[사용자 브라우저]
      │
      ├─ 페이지 요청 (HTML/JS/CSS)
      │     └── HTTPS → kmi-frontend (Next.js :3000)
      │
      ├─ API 호출 (PocketBase SDK: 투표, 목록 조회 등)
      │     └── /pb/* → Next.js 리라이트 → http://kmi-pocketbase:8090/*
      │           (같은 출처 요청이므로 CORS 없음)
      │
      └─ 이미지 파일 로드 (<img src>)
            └── HTTPS → kmi-pocketbase 직접 (CORS 미적용, 프록시 생략)

[kmi-pocketbase Container]
      ├─ REST API 자동 생성 (collections, records, files)
      ├─ 관리자 UI (/_/)
      ├─ JS 훅 (pb_hooks/main.pb.js)
      └─ 파일 저장 → /pb/pb_data/storage/ → Azure Files NAS
```

### 데이터 흐름: 이미지 업로드

```
브라우저
  → Canvas API로 PNG 압축 (JPEG 85%, max 1920px)
  → FormData POST /pb/api/collections/images/records
  → Next.js 프록시 → PocketBase
  → PocketBase 훅: status = "approved" 자동 설정
  → 파일 저장: /pb/pb_data/storage/{collectionId}/{recordId}/{filename}
  → Azure Files NAS에 영구 보존
```

### 데이터 흐름: 이미지 표시

```
브라우저
  → <img src="https://kmi-pocketbase.{domain}/api/files/..."> 직접 요청
  → PocketBase가 Azure Files NAS에서 파일 읽어 반환
  (Next.js 프록시 생략 — 프록시 경유 시 60%만 전달되는 버그 회피)
```

### PocketBase 컬렉션 스키마

**contests**
| 필드 | 타입 | 설명 |
|------|------|------|
| title | text (필수) | 콘테스트 제목 |
| description | text | 설명 |
| is_active | bool | 진행 중 여부 |

**images**
| 필드 | 타입 | 설명 |
|------|------|------|
| contest_id | relation → contests | 소속 콘테스트 |
| file | file (10MB) | 이미지 파일 |
| description | text (200자) | 작품 설명 |
| prompt | text | 사용한 AI 프롬프트 |
| status | select | pending / approved / rejected |
| uploader_initials | text | 업로더 이니셜 |
| ip_hash | text | IP base64 해시 |

**votes**
| 필드 | 타입 | 설명 |
|------|------|------|
| image_id | relation → images | 투표 대상 |
| initials | text | 투표자 이니셜 |
| ip_hash | text | 투표자 IP 해시 |

> UNIQUE INDEX on `(image_id, ip_hash)` — DB 레벨 중복 투표 방지

---

## 왜 컨테이너를 사용하는가?

### 1. 환경 일치 보장

개발자 노트북, CI 서버, Azure 클라우드가 **정확히 동일한 실행 환경**을 공유합니다. "내 컴퓨터에서는 되는데"라는 문제가 사라집니다.

```
로컬 (Mac M2)  →  Docker 이미지  →  Azure Container Apps
        ↑ 동일한 Alpine Linux + Node 20 + PocketBase 바이너리
```

### 2. 서비스 격리

프론트엔드(Node.js)와 백엔드(PocketBase)가 **별도 컨테이너**로 분리되어 있습니다:
- 각자 독립적으로 재시작, 업데이트, 스케일 가능
- 한 서비스 장애가 다른 서비스에 영향을 주지 않음
- 리소스(CPU, 메모리)를 서비스별로 독립 할당

### 3. 배포 단순화

```bash
# 로컬 실행
docker compose up --build

# Azure 배포 (CI/CD 파이프라인에서 동일하게 실행 가능)
az acr build --registry kmiacr2025 --image kmi-frontend:latest ./frontend
az containerapp update --name kmi-frontend --image kmiacr2025.azurecr.io/kmi-frontend:latest
```

복잡한 서버 설정, nginx 구성, 프로세스 관리 도구 없이 이미지 한 줄로 배포됩니다.

### 4. 멀티 아키텍처 지원

PocketBase Dockerfile이 CPU 아키텍처를 자동 감지합니다:
```dockerfile
RUN ARCH=$(uname -m | sed 's/x86_64/amd64/;s/aarch64/arm64/') && \
    wget https://github.com/pocketbase/pocketbase/releases/download/v${PB_VERSION}/pocketbase_${PB_VERSION}_linux_${ARCH}.zip
```
Apple Silicon(M1/M2)과 Intel/AMD64 서버 모두에서 동작합니다.

---

## 왜 볼륨을 사용하는가?

### 컨테이너의 기본 특성: 재시작하면 데이터가 사라진다

컨테이너는 **무상태(stateless)**가 기본입니다. 컨테이너를 재시작하거나 새 버전으로 업데이트하면 컨테이너 내부에 저장된 모든 파일이 초기화됩니다.

```
컨테이너 재시작 시나리오:
  [이미지 업로드됨] → [컨테이너 업데이트] → 💥 이미지 파일 삭제됨
```

### 볼륨: 데이터를 컨테이너 외부에 보존

볼륨은 컨테이너 생명주기와 **독립적으로 데이터를 보존**합니다.

```
컨테이너 업데이트 후:
  [이미지 업로드됨] → [컨테이너 업데이트] → [볼륨에서 파일 복원됨] ✅
```

### 로컬 vs 클라우드 볼륨 전략

| 환경 | SQLite DB | 이미지 파일 |
|------|-----------|-------------|
| 로컬 개발 | `./data/pb_data/` (로컬 폴더) | 동일 |
| Azure (운영) | 컨테이너 로컬 임시 스토리지 | Azure Files NAS |

### Azure에서 SQLite를 NAS에 올리지 않는 이유

Azure Files는 SMB(Windows 파일 공유) 프로토콜을 사용합니다. SQLite는 파일 잠금(POSIX flock)이 필요한데, **SMB가 이를 지원하지 않아** `SQLITE_BUSY` 오류가 발생합니다.

```
해결 전: Azure Files → /pb/pb_data (SQLite + 이미지 모두 NAS)
           → SQLITE_BUSY 오류로 서비스 불가

해결 후: Azure Files → /pb/pb_data/storage (이미지 파일만 NAS)
           SQLite DB → 컨테이너 로컬 임시 스토리지 (잠금 가능)
```

> **⚠️ 주의**: 현재 구조에서 PocketBase 컨테이너를 재시작하면 SQLite DB(콘테스트, 투표 기록)가 초기화됩니다. 이미지 파일만 NAS에 영구 보존됩니다.

---

## 로컬 실행 방법

### 사전 요구사항

- [Docker Desktop](https://www.docker.com/products/docker-desktop/) 설치
- Git

### 1단계: 저장소 클론

```bash
git clone https://github.com/skilleat-labs/Image-contest-platform.git
cd Image-contest-platform
```

### 2단계: 데이터 디렉토리 생성

```bash
mkdir -p data/pb_data
```

### 3단계: 실행

```bash
docker compose up --build
```

### 접속

| 서비스 | 주소 |
|--------|------|
| 사이트 | http://localhost:3000 |
| PocketBase 관리자 | http://localhost:8090/_/ |
| 관리자 단축 URL | http://localhost:3000/admin |

### 관리자 계정 (기본값)

```
이메일: admin@kmi.com
비밀번호: admin1234
```

### 콘테스트 시작하기

1. `http://localhost:8090/_/` 접속 → 관리자 로그인
2. **Collections** → `contests` → **New record** 클릭
3. `title`, `description` 입력, `is_active` → true 설정 후 저장
4. `http://localhost:3000` 에서 콘테스트 확인
5. 참가자는 콘테스트 클릭 → 이니셜 입력 → 이미지 업로드
6. 관리자가 `images` 컬렉션에서 업로드된 이미지 `status`를 `approved`로 변경 (훅으로 자동 승인도 가능)

### 컨테이너 종료

```bash
docker compose down          # 컨테이너만 종료 (데이터 유지)
docker compose down -v       # 컨테이너 + 볼륨 삭제 (데이터 초기화)
```

---

## Azure 배포 방법

### 사전 요구사항

- [Azure CLI](https://docs.microsoft.com/cli/azure/install-azure-cli) 설치 및 `az login` 완료
- Azure 구독

### 1단계: 리소스 그룹 및 Container Registry 생성

```bash
az group create --name kmi-rg --location koreacentral

az acr create \
  --resource-group kmi-rg \
  --name kmiacr2025 \
  --sku Basic \
  --admin-enabled true
```

### 2단계: Azure Files 스토리지 생성 (이미지 영구 보존용)

```bash
az storage account create \
  --name kmistorage2025 \
  --resource-group kmi-rg \
  --location koreacentral \
  --sku Standard_LRS

az storage share create \
  --account-name kmistorage2025 \
  --name pb-data
```

### 3단계: Container Apps 환경 생성

```bash
STORAGE_KEY=$(az storage account keys list \
  --account-name kmistorage2025 \
  --resource-group kmi-rg \
  --query "[0].value" -o tsv)

az containerapp env create \
  --name kmi-env \
  --resource-group kmi-rg \
  --location koreacentral

az containerapp env storage set \
  --name kmi-env \
  --resource-group kmi-rg \
  --storage-name kmi-nas \
  --azure-file-account-name kmistorage2025 \
  --azure-file-account-key $STORAGE_KEY \
  --azure-file-share-name pb-data \
  --access-mode ReadWrite
```

### 4단계: PocketBase 이미지 빌드 및 배포

```bash
az acr build \
  --registry kmiacr2025 \
  --image kmi-pocketbase:latest \
  ./pocketbase

az containerapp create \
  --name kmi-pocketbase \
  --resource-group kmi-rg \
  --environment kmi-env \
  --image kmiacr2025.azurecr.io/kmi-pocketbase:latest \
  --registry-server kmiacr2025.azurecr.io \
  --target-port 8090 \
  --ingress external \
  --min-replicas 1 \
  --max-replicas 1 \
  --revision-suffix v1 \
  --set-env-vars "PB_ADMIN_EMAIL=admin@kmi.com" "PB_ADMIN_PASSWORD=<강력한_비밀번호>"

# NAS 볼륨 마운트 (이미지 파일 영구 보존)
az containerapp volume attach \
  --name kmi-pocketbase \
  --resource-group kmi-rg \
  --storage-name kmi-nas \
  --storage-type AzureFile \
  --mount-path /pb/pb_data/storage

# PocketBase 외부 URL 확인
PB_URL=$(az containerapp show \
  --name kmi-pocketbase \
  --resource-group kmi-rg \
  --query "properties.configuration.ingress.fqdn" -o tsv)
echo "PocketBase URL: https://$PB_URL"
```

### 5단계: Frontend 이미지 빌드 및 배포

```bash
az acr build \
  --registry kmiacr2025 \
  --image kmi-frontend:latest \
  --build-arg PB_INTERNAL_URL=http://kmi-pocketbase \
  --build-arg NEXT_PUBLIC_PB_URL=https://$PB_URL \
  ./frontend

az containerapp create \
  --name kmi-frontend \
  --resource-group kmi-rg \
  --environment kmi-env \
  --image kmiacr2025.azurecr.io/kmi-frontend:latest \
  --registry-server kmiacr2025.azurecr.io \
  --target-port 3000 \
  --ingress external \
  --min-replicas 1 \
  --max-replicas 3 \
  --revision-suffix v1

# 사이트 URL 확인
SITE_URL=$(az containerapp show \
  --name kmi-frontend \
  --resource-group kmi-rg \
  --query "properties.configuration.ingress.fqdn" -o tsv)
echo "사이트 URL: https://$SITE_URL"
```

### 재배포 (코드 변경 시)

```bash
# Frontend만 재배포
az acr build \
  --registry kmiacr2025 \
  --image kmi-frontend:latest \
  --build-arg PB_INTERNAL_URL=http://kmi-pocketbase \
  --build-arg NEXT_PUBLIC_PB_URL=https://$PB_URL \
  ./frontend

az containerapp update \
  --name kmi-frontend \
  --resource-group kmi-rg \
  --image kmiacr2025.azurecr.io/kmi-frontend:latest \
  --revision-suffix v2  # 버전 숫자 증가
```

---

## 환경 변수 정리

| 변수 | 위치 | 설명 |
|------|------|------|
| `PB_ADMIN_EMAIL` | PocketBase 컨테이너 런타임 | 최초 슈퍼유저 이메일 |
| `PB_ADMIN_PASSWORD` | PocketBase 컨테이너 런타임 | 최초 슈퍼유저 비밀번호 |
| `PB_INTERNAL_URL` | Frontend **빌드 인자** | Next.js SSR/리라이트가 사용하는 PocketBase 내부 URL |
| `NEXT_PUBLIC_PB_URL` | Frontend **빌드 인자** | 브라우저에서 이미지 직접 로드 시 사용하는 PocketBase 외부 URL |

> **중요**: `NEXT_PUBLIC_*` 변수는 Next.js 빌드 시 JS 번들에 인라인으로 삽입됩니다.
> 컨테이너 런타임 환경 변수로 설정해도 **효과 없음** — 반드시 `--build-arg`로 전달해야 합니다.

---

## 운영 중 알려진 이슈 및 해결

자세한 이슈 트래커는 [Notion 문서](https://app.notion.com/p/382095f42e138157af57eab66a092030)에서 확인하세요.

### SQLite BUSY 오류 (Azure Files에 DB 저장 시)

Azure Files SMB가 SQLite 파일 잠금을 지원하지 않아 발생합니다. 이미지 파일만 NAS에 마운트하고, DB는 로컬 임시 스토리지에 유지하는 방식으로 해결합니다.

### NEXT_PUBLIC_PB_URL 런타임 무효

Next.js 특성상 빌드 타임에 번들에 삽입되어야 합니다. 코드나 PocketBase URL 변경 시 반드시 `--build-arg`를 포함하여 재빌드해야 합니다.

### Next.js 프록시 이미지 잘림

Next.js `/pb/*` 리라이트 프록시가 대용량 파일(1.5MB 기준 60%만 전달)을 중간에 잘라내는 버그가 있습니다. `<img>` 태그에는 CORS가 적용되지 않으므로 이미지 파일은 PocketBase 직접 URL로 로드하도록 `getImageUrl()`을 구현했습니다.

### PocketBase 재시작 시 DB 초기화

SQLite가 컨테이너 임시 스토리지에 있으므로 컨테이너 재시작 시 DB가 초기화됩니다. `start.sh`의 `superuser upsert`로 슈퍼유저는 자동 복구되지만, 콘테스트와 투표 데이터는 유실됩니다. 해결 방법은 [향후 개선 방향](#향후-개선-방향) 참고.

---

## 향후 개선 방향

### 1단계: 데이터 영속성 확보 (긴급)

현재 가장 큰 문제는 **PocketBase 재시작 시 DB 초기화**입니다.

**방법 A: PostgreSQL 외부 DB로 전환**
PocketBase는 SQLite 전용이므로, 동등한 기능의 **Directus**, **Strapi** 또는 직접 **PostgreSQL + Prisma** 조합으로 전환이 필요합니다. Azure Database for PostgreSQL은 SMB 잠금 문제 없이 완전한 영속성을 제공합니다.

**방법 B: NFS 마운트 사용**
Azure Files를 SMB 대신 **NFS 프로토콜**로 마운트하면 POSIX 파일 잠금을 지원하여 SQLite를 NAS에 저장할 수 있습니다. (Premium tier 스토리지 필요)

### 2단계: 이미지 CDN 도입

현재 모든 이미지 요청이 PocketBase 컨테이너를 거칩니다. 참여자가 많아지면 병목이 됩니다.

```
현재: 브라우저 → PocketBase → Azure Files
개선: 브라우저 → Azure CDN → Azure Blob Storage
```

- **Azure CDN + Blob Storage**: 이미지를 Blob에 저장하고 CDN으로 전 세계 배포
- 업로드 시 PocketBase → Blob Storage 자동 복제 또는 직접 Blob 업로드

### 3단계: 보안 강화

현재는 교육용으로 보안이 최소화되어 있습니다.

- **IP 해시 기반 식별의 한계**: VPN, 공유 IP 환경에서 충돌 가능 → 실명 인증 or OAuth 도입
- **관리자 URL 보호**: `/admin` 경로에 IP 제한 또는 Basic Auth 추가
- **파일 검증**: 업로드 시 실제 이미지 파일인지 서버 레벨 검증 (현재는 MIME type만 체크)
- **Rate limiting**: 동일 IP에서 단시간 대량 업로드/투표 차단

### 4단계: 실시간 업데이트

현재는 페이지 새로고침 없이 실시간 투표 수 반영이 안 됩니다.

- **PocketBase Realtime API**: PocketBase에 내장된 SSE(Server-Sent Events) 기반 실시간 구독 사용
```typescript
pb.collection('votes').subscribe('*', (e) => {
  // 투표 변경 시 실시간 UI 업데이트
});
```

### 5단계: CI/CD 파이프라인

현재는 수동으로 `az acr build` + `az containerapp update`를 실행합니다.

```yaml
# GitHub Actions 예시
on:
  push:
    branches: [main]
jobs:
  deploy:
    steps:
      - az acr build ...
      - az containerapp update ...
```

GitHub Actions + Azure 서비스 주체(Service Principal)로 `main` 브랜치 푸시 시 자동 배포를 구현할 수 있습니다.

### 6단계: 모니터링 및 알림

- **Azure Monitor**: 컨테이너 CPU/메모리 사용량, 응답 시간 추적
- **Application Insights**: 프론트엔드 에러 트래킹, 사용자 행동 분석
- **Slack 알림**: 이미지 업로드 시 관리자에게 승인 요청 알림

---

## 라이선스

교육 및 내부 사용 목적으로 자유롭게 활용하세요.
