<p align="center"><img src="frontend/public/icon-192.png" alt="" width="96"></p>

<h1 align="center">SelfHostedAdmin</h1>

<p align="center">
<a href="https://github.com/Occam-LLC/SelfHostedAdmin/actions/workflows/ci.yml"><img src="https://github.com/Occam-LLC/SelfHostedAdmin/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
<a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT"></a>
</p>

<p align="center"><a href="README.md">English</a> · <a href="README.ja.md">日本語</a> · <a href="README.zh-CN.md">简体中文</a> · <b>한국어</b></p>

내 Mac에서 GitHub 셀프 호스티드 러너를 운영하기 위한 웹 대시보드입니다. 터미널 없이 화면에서 러너를 추가하고 삭제할 수 있습니다. GitHub에서는 러너의 온라인 여부만 알 수 있지만, SelfHostedAdmin에서는 지금 무엇을 하는지, 최근 상태가 어떤지, 머신이 버티고 있는지를 알 수 있습니다.

![개요](docs/screenshots/overview.ko.png)

## 기능

- **개요** — 알림(러너 중지, 평소보다 훨씬 느린 작업, 실패, 디스크 부족), 실행 중인 작업과 현재 단계, 최근 24시간 현황
- **작업 목록** — 최근 30일의 모든 작업을 25건씩 표시. 기간, 결과, 러너, 작업 종류로 필터링
- **작업 상세** — 단계별 결과와 소요 시간, 캐시 적중/실패, 해당 작업만의 **로그**(실행 중에는 실시간, 종료 후 30일간 보관)
- **분석** — 작업 종류별 성공률, 소요 시간 중앙값·최장·합계, 붐비는 시간대
- **러너** — 추가와 삭제, 시작·중지·재시작. 상태, 버전, 디스크 사용량 내역
- **머신** — CPU 부하, 메모리, 디스크, 러너별 사용량
- **설정** — 언어, GitHub 연결, SelfHostedAdmin 업데이트와 재시작
- English, 日本語, 简体中文, 한국어 지원 (기본값은 영어)
- 앱으로 설치 가능 (PWA), 다크 테마

## 스크린샷

### 작업 상세

![작업 상세](docs/screenshots/job.png)

### 작업 목록

![작업 목록](docs/screenshots/jobs.png)

### 분석

![분석](docs/screenshots/insights.png)

### 러너 목록

![러너 목록](docs/screenshots/runners.png)

### 러너 상세

![러너 상세](docs/screenshots/runner.png)

모든 스크린샷은 가상의 데모 데이터입니다.

## 빠른 시작

작업을 실행할 Mac의 터미널에 다음 줄을 한 번만 붙여 넣습니다. 필요하면 [Bun](https://bun.sh)도 설치하고, SelfHostedAdmin을 지금 바로 그리고 로그인할 때마다 시작합니다. 이후의 작업은 모두 브라우저에서 합니다.

```sh
curl -fsSL https://raw.githubusercontent.com/Occam-LLC/SelfHostedAdmin/main/install.sh | bash
```

1. http://localhost:43110/settings 를 열고 GitHub를 연결합니다. 화면의 버튼을 누르면 필요한 항목이 채워진 GitHub App 생성 화면이 열립니다. 앱을 만들고 저장소를 선택하면 끝입니다. 복사할 것이 없고 만료되지도 않습니다. 토큰으로도 연결할 수 있습니다.
2. **러너** 화면에서 러너 추가를 선택하고 저장소나 조직을 입력합니다. 러너 한 대는 한 번에 작업 하나만 실행하므로, 동시에 실행할 작업 수만큼 반복합니다.
3. 러너 삭제는 해당 러너 화면에서 언제든 할 수 있습니다. 작업 중인 러너는 작업을 마친 뒤 처리됩니다.

업데이트도 **설정** 화면에서 합니다. 그동안 러너와 작업은 멈추지 않습니다.

기본값은 환경 변수로 바꿀 수 있습니다.

| 환경 변수     | 기본값                      | 설명                                                                                      |
| ------------- | --------------------------- | ----------------------------------------------------------------------------------------- |
| `PORT`        | `43110`                     | 수신 포트                                                                                 |
| `RUNNERS_DIR` | `~/SelfHostedAdmin-runners` | 러너를 설치하는 위치                                                                      |
| `DATA_DIR`    | `~/.selfhostedadmin`        | GitHub App의 개인 키 또는 토큰, 작업 로그와 캐시 결과, 삭제한 러너의 기록을 저장하는 위치 |

## 동작 방식

| 표시 항목                  | 읽는 위치                                    |
| -------------------------- | -------------------------------------------- |
| 레이블, GitHub 연결        | GitHub API                                   |
| 러너 이름, 등록 대상, 버전 | `.runner`, `bin/`                            |
| 실행/중지, 작업 중/대기    | `Runner.Listener` / `Runner.Worker` 프로세스 |
| 작업 기록과 결과           | 서비스의 `stdout.log`                        |
| 현재 작업과 단계           | `_diag/Worker_*.log`                         |
| 작업 로그                  | `_diag/pages/` (작업 실행 중에 복사)         |
| 캐시 적중/실패             | `_diag/pages/` (작업 실행 중에 기록)         |
| 러너 디스크 사용량         | 각 작업 폴더의 `du` (최대 10분 간격)         |

러너는 로그를 쓰기 전에 시크릿을 마스킹하며, SelfHostedAdmin은 러너의 자격 증명 파일을 읽지 않습니다. GitHub App의 개인 키나 토큰은 내 사용자만 읽을 수 있는 파일에 저장하고 GitHub 호출에만 쓰며, 다시 표시하지 않습니다. 다만 작업은 같은 사용자로 실행되어 이 파일을 읽을 수 있으므로, 러너가 필요한 저장소만 대상으로 하고 신뢰하는 워크플로만 실행하세요.

## 다른 기기에서 접속

서버에는 **자체 인증이 없으며** `127.0.0.1` 에서만 수신합니다. 외부에서 쓰려면 Cloudflare Tunnel과 Cloudflare Access처럼 인증을 수행하는 프록시 뒤에 두세요. 인증 없이 공개하면 접속할 수 있는 누구나 작업 로그를 보고 러너를 변경할 수 있습니다. 앱 설치에는 HTTPS 또는 localhost가 필요합니다.

## 제한 사항

- macOS 전용입니다. 러너는 SelfHostedAdmin을 설치한 사용자의 서비스로 실행됩니다.
- 러너 한 대는 한 번에 작업 하나만 실행하므로, 작업 N개를 동시에 실행하려면 러너 N대가 필요합니다. 작업 폴더도 러너마다 필요합니다. 포트나 작업 폴더 밖의 파일을 함께 쓰는 작업은 서로 방해할 수 있습니다.
- 직접 설치한 러너는 버튼 하나로 가져올 수 있습니다. 가져오기 전에는 그 작업이 표시되지 않습니다.
- 러너의 내부 로그 형식에 의존하므로 러너 업데이트로 동작하지 않을 수 있습니다.
- 로그는 SelfHostedAdmin이 실행 중일 때 돌아간 작업만 남습니다. 빠진 부분이 있는 로그에는 그 사실을 표시합니다. 로그는 30일간, 합계 1 GB까지 보관합니다.
- 캐시 결과는 SelfHostedAdmin이 실행되는 동안 돌아간 작업에만 남습니다. 또한 `actions/cache` 및 공식 `setup-*`와 같은 형식으로 로그를 남기는 액션만 지원합니다.
- 대기 중인 작업은 보이지 않습니다.

## 개발

```sh
bun run dev           # API는 :43110, 핫 리로드 UI는 :5173
bun run demo          # 가상의 러너로 :43111 에서 실행 (먼저 빌드)
bun run screenshots   # 로컬 Chrome으로 스크린샷 다시 찍기 (먼저 빌드)
bun run test
bun run verify        # 포맷, 린트, 타입 검사 (처음 클론했다면 `bun run codegen` 먼저)
```

문구는 `frontend/src/i18n/locales/` 에 있습니다. `en.ts` 가 원본이며, 키가 빠진 언어는 타입 검사에서 거부됩니다. API 문서는 `/api/docs` 에 있습니다. 스키마를 바꾸면 `bun run codegen` 을 실행하고 `backend/openapi.json` 을 커밋하세요. 설계는 [DESIGN.md](./DESIGN.md) 에 있습니다.

## 라이선스

MIT — [LICENSE](./LICENSE)
