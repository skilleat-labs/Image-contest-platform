# KMI AI 이미지 콘테스트 플랫폼

## 프로젝트 개요
AI로 생성한 이미지를 업로드하고, 하트 투표로 순위를 매기는 교육용 콘테스트 플랫폼.
관리자가 콘테스트 방을 생성/삭제하고, 참여자는 이니셜로 입장해 작품을 올리고 투표한다.

---

## 기술 스택

| 역할 | 기술 | 버전 |
|------|------|------|
| 프론트엔드 | Next.js (App Router) | 14.2.5 |
| 스타일 | Tailwind CSS | 3.x |
| 언어 | TypeScript | 5.x |
| 백엔드 + DB | PocketBase | 0.39.4 |
| 컨테이너 | Docker / Docker Compose | - |
| 인프라 (운영) | Azure Container Apps + NAS Volume | - |

---

## 디렉토리 구조

```
kmi/
├── pocketbase/
│   ├── Dockerfile                  # Alpine + PocketBase 바이너리 (arm64/amd64 자동 감지)
│   └── pb_hooks/
│       └── main.pb.js              # DB 스키마 자동 생성 + 중복투표 방지 훅
│
├── frontend/
│   ├── Dockerfile                  # Node 20 멀티스테이지 빌드 (standalone 출력)
│   ├── next.config.js              # standalone 모드, /pb/* 리버스 프록시 설정
│   ├── tailwind.config.js
│   ├── tsconfig.json               # target: es2017
│   ├── package.json
│   │
│   ├── app/
│   │   ├── layout.tsx              # 전체 레이아웃 (헤더 포함)
│   │   ├── globals.css             # Tailwind + 커스텀 컴포넌트 클래스
│   │   ├── page.tsx                # 홈: 콘테스트 목록
│   │   │
│   │   ├── contests/[id]/
│   │   │   ├── page.tsx            # 갤러리 + 투표 + 랭킹 + 수정/삭제
│   │   │   └── upload/
│   │   │       └── page.tsx        # 이미지 업로드 폼
│   │   │
│   │   └── api/ip/
│   │       └── route.ts            # 클라이언트 IP → base64 해시 반환
│   │
│   └── lib/
│       └── pocketbase.ts           # PocketBase 클라이언트 + 타입 + 헬퍼 함수
│
├── data/
│   └── pb_data/                    # PocketBase 데이터 (로컬 볼륨 마운트, NAS 대체)
│       └── storage/                # 업로드된 이미지 파일
│
├── docker-compose.yml              # 로컬 개발 환경
├── azure/
│   └── container-apps.yml          # Azure 배포 설정
└── ARCHITECTURE.md                 # 이 문서
```

---

## 아키텍처 흐름

```
[브라우저]
    │
    ├── API 요청 (PocketBase SDK)
    │   → http://localhost:3000/pb/* (Next.js 리버스 프록시)
    │   → http://pocketbase:8090/* (Docker 내부 네트워크)
    │
    ├── 페이지 렌더링
    │   → Next.js 14 App Router (Client Components)
    │
[Next.js 컨테이너 :3000]
    └── /pb/* 리라이트 → PocketBase :8090

[PocketBase 컨테이너 :8090]
    ├── REST API 자동 생성
    ├── 관리자 UI (/_/)
    ├── JS 훅 (pb_hooks/main.pb.js)
    └── 파일 저장소 → NAS Volume (/pb/pb_data/storage/)
```

---

## PocketBase 컬렉션 스키마

### contests (콘테스트 방)
| 필드 | 타입 | 설명 |
|------|------|------|
| title | text (필수) | 콘테스트 제목 |
| description | text | 설명 |
| is_active | bool | 진행 중 여부 |
| created / updated | autodate | 자동 타임스탬프 |

- listRule/viewRule: `""` (공개)
- createRule/updateRule/deleteRule: 슈퍼유저만

### images (업로드된 작품)
| 필드 | 타입 | 설명 |
|------|------|------|
| contest_id | relation → contests | 소속 콘테스트 |
| file | file (최대 10MB) | 이미지 파일 (jpg/png/webp) |
| description | text (필수, 200자) | 작품 설명 |
| prompt | text (선택) | 사용한 AI 프롬프트 |
| status | select | pending / approved / rejected |
| uploader_initials | text | 업로더 이니셜 |
| ip_hash | text | IP base64 해시 (소유자 식별) |
| created / updated | autodate | 자동 타임스탬프 |

- 모든 규칙: `""` (공개)
- 업로드 시 status 기본값 → `approved` (훅에서 설정)

### votes (투표 기록)
| 필드 | 타입 | 설명 |
|------|------|------|
| image_id | relation → images (cascade delete) | 투표 대상 이미지 |
| initials | text | 투표자 이니셜 |
| ip_hash | text | 투표자 IP 해시 |
| created / updated | autodate | 자동 타임스탬프 |

- UNIQUE INDEX on (image_id, ip_hash) → DB 레벨 중복 방지
- 훅에서도 중복 체크 후 BadRequestError 반환

---

## 핵심 구현 포인트

### 익명 투표 중복 방지
```
투표 식별 = IP 해시 + 이니셜
→ PocketBase 훅(onRecordCreateRequest)에서 사전 체크
→ DB UNIQUE INDEX로 이중 방지
→ 프론트에서 낙관적 업데이트 + 실패 시 롤백
```

### 이미지 URL 프록시 구조
```
브라우저 요청: /pb/api/files/{collectionId}/{imageId}/{filename}
Next.js 리라이트: → http://pocketbase:8090/api/files/...
이유: next/image 서버사이드에서 localhost:8090 직접 접근 불가 (컨테이너 격리)
```

### 이니셜 기반 소유자 식별
```
소유자 판단 조건: image.uploader_initials === initials && image.ip_hash === ipHash
→ 본인 작품에만 수정(✏️) / 삭제(🗑️) 버튼 노출 (hover 시)
→ 완벽한 보안은 아니나 교육용으로 충분
```

### 콘테스트 방 접근 흐름
```
1. 첫 진입 시 이니셜 입력 모달
2. localStorage에 kmi_initials_{contestId} 저장
3. 이니셜 + IP 해시로 투표/업로드 식별
4. 로그아웃 = localStorage 초기화 → 이니셜 재입력
```

---

## 로컬 실행

```bash
cd /Users/nurikim/kmi
mkdir -p data/pb_data
docker compose up --build
```

| 서비스 | 주소 |
|--------|------|
| 사이트 | http://localhost:3000 |
| PocketBase 관리자 | http://localhost:8090/_/ |

**관리자 계정**: admin@kmi.com / admin1234

---

## 주요 환경 변수

| 변수 | 위치 | 값 | 용도 |
|------|------|-----|------|
| NEXT_PUBLIC_PB_URL | frontend (런타임) | http://localhost:8090 | 브라우저 → PocketBase SDK |
| PB_INTERNAL_URL | frontend Dockerfile (빌드타임) | http://pocketbase:8090 | Next.js 리라이트 대상 |
| PB_URL | docker-compose | http://pocketbase:8090 | 내부 서비스 통신 |

---

## Azure 배포 시 변경 사항

1. `azure/container-apps.yml`에서 Azure Files (NAS) 계정 정보 입력
2. PocketBase 컨테이너의 `/pb/pb_data` → Azure Files 마운트
3. `NEXT_PUBLIC_PB_URL` → 실제 도메인으로 변경
4. `PB_INTERNAL_URL` → Azure 내부 서비스 URL로 변경

---

## 페이지별 주요 기능

### `/` (홈)
- 활성 콘테스트 목록 표시
- `pb.collection('contests').getFullList({ filter: 'is_active = true' })`

### `/contests/[id]` (갤러리)
- 이니셜 입력 모달 (최초 1회)
- 30개씩 페이지네이션 (`getList(page, 30, ...)`)
- 하트 투표 토글 (낙관적 업데이트)
- 이미지 클릭 → 상세 모달 (원본 이미지 + 프롬프트)
- 본인 작품 hover → 수정/삭제 버튼
- 투표 수 내림차순 정렬 + 🥇🥈🥉 랭킹

### `/contests/[id]/upload` (업로드)
- 드래그앤드롭 파일 선택
- 설명 필수 (200자) + 프롬프트 선택
- 업로드 즉시 갤러리 공개 (status: approved)
