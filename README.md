# 오늘의 웰니스

Expo SDK 54 기반 iOS·Android React Native 앱입니다.

## 개발 실행

Node.js 20.19 이상에서 프로젝트 폴더를 열고 실행합니다.

```sh
pnpm install
pnpm start
```

개발 서버 안내에 따라 호환되는 Expo Go 또는 개발 빌드에서 여세요. Android 에뮬레이터는 `pnpm android`로 열 수 있습니다. Windows에서 iOS 시뮬레이터를 실행하려면 macOS 환경이 필요합니다.

## Codex에서 미리보기

`pnpm web`을 실행하고 Expo가 표시한 로컬 주소를 Codex의 내장 브라우저에서 엽니다. React Native Web이 앱과 같은 화면 코드를 렌더링합니다. 웹 테스트 데이터는 현재 브라우저와 주소에만 저장되며 실제 기기의 기록과 공유되지 않습니다. 카메라 권한과 기타 기기 기능은 Expo Go 또는 개발 빌드에서 확인합니다.

## Android 내부 테스트 APK

Expo 계정을 연결한 뒤 `npx eas-cli build --platform android --profile preview`를 실행합니다. 저장된 테스트 기록은 설치마다 기기 로컬에서 관리됩니다.

## 구현 범위

- InBody 및 InBody+ 참고 · 체성분 직접 입력, 카메라/앨범 결과표 첨부, 이력, 지표별 변화, 검사 간 비교
- Waterllama 참고 · 일일 목표, 빠른 기록, 수정·삭제, 남은 양과 기기 내 이력
- Flo 참고 · 실제 시작일 정정, 예상일 자동 계산, 체성분 타임라인
- 투명 강아지 이미지 및 기록 시 네이티브 애니메이션. 기기의 동작 줄이기 설정을 따릅니다.
- Astryx 웹 시안의 카드와 간격을 React Native 컴포넌트로 구현했습니다.
- 원격 인바디 조회 및 사진 수치 자동 추출은 연결 전입니다. 사진 첨부는 수동 입력을 보조합니다.


## Supabase 연결

1. Supabase 프로젝트에서 `supabase/migrations/202611270001_wellness_records.sql`을 적용합니다.
2. Email 인증을 활성화하고 배포 주소를 Site URL과 Redirect URLs에 추가합니다.
3. `.env.example`을 `.env.local`로 복사한 뒤 Project URL과 Publishable API Key를 입력합니다. 서버 전용 키는 앱에 넣지 않습니다.
4. Expo를 다시 시작하거나 `pnpm exec expo export --platform web`으로 웹을 다시 빌드합니다. 공개 값은 빌드 시 반영됩니다.

Supabase를 설정하면 이메일 가입, 이메일 확인, 로그인, 로그아웃을 사용할 수 있습니다. 체성분, 물 섭취, 수면, 월경 주기와 설정은 로그인한 계정에 저장됩니다. 결과표 사진은 비공개 스토리지에 저장합니다. 이전 로컬 기록은 계정으로 자동 업로드하지 않습니다.
