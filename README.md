# Orange Pixel Archive

크림/오렌지 픽셀 스타일의 개인 홈페이지입니다. 방문자는 읽기 전용이며, 관리자 로그인 후에만 글·캐릭터·설정을 관리할 수 있습니다.

## 구성
- Cloudflare Workers + D1 데이터베이스
- 정적 프론트엔드: `public/`
- API 및 관리자 인증: `src/index.js`
- 캐릭터: 2:3 대표 이미지, 이미지 위 제목, 자유 태그, 제작 사이트 이름/URL 여러 개, 등장인물별 이미지·이름·개별 태그 카드, 작태코드
- 캐릭터 검색: 제목 검색, 태그 다중 필터, 제작 사이트 필터, 정렬
- 공지: 메인 페이지 고정 공지 표시 및 고정/해제
- 사담/공지/캐릭터 작성·수정·삭제는 관리자만 가능

## 배포 준비
1. GitHub에 이 폴더의 파일을 저장합니다.
2. Cloudflare 대시보드에서 **Workers & Pages → D1 SQL Database**를 만들고 이름을 `orange-pixel-archive`로 지정합니다.
3. D1의 Console에서 `schema.sql` 내용을 실행합니다.
4. D1의 Database ID를 복사해 `wrangler.toml`의 `database_id`에 붙여넣습니다.
5. Worker 설정의 Variables and Secrets에서 `ADMIN_PASSWORD`를 **Secret**으로 추가합니다. 관리자 비밀번호는 코드나 GitHub에 넣지 마세요.
6. Cloudflare Workers에서 GitHub 저장소를 연결해 배포합니다. Build command는 비워두고 Deploy command는 `npx wrangler deploy`를 사용합니다.
7. `wrangler.toml`의 `database_id`가 올바른지 확인하고 배포합니다.

CLI로 배포하는 경우:
```bash
npm install -D wrangler
npx wrangler login
npx wrangler d1 create orange-pixel-archive
# 반환된 database_id를 wrangler.toml에 입력
npx wrangler d1 execute orange-pixel-archive --remote --file=./schema.sql
npx wrangler secret put ADMIN_PASSWORD
npx wrangler deploy
```

## 관리자 접속
홈페이지 오른쪽 아래 연필 버튼 또는 `/admin`으로 들어가 `ADMIN_PASSWORD`에 설정한 비밀번호로 로그인합니다. 로그인 쿠키는 HttpOnly/Secure/SameSite로 발급되며 7일 후 만료됩니다.

## 이미지 등록
캐릭터 등록 화면에서 대표 이미지 URL을 입력하고, `＋ 등장인물 추가`로 인물별 이름·이미지 URL·인물 태그를 등록합니다. 이미지 직접 업로드는 포함하지 않았으며 공개적으로 접근 가능한 `https://` 이미지 주소를 사용하세요. 기존 이름 문자열로 저장한 등장인물도 수정 화면에서 이름으로 자동 변환됩니다.

## 보안 메모
- `ADMIN_PASSWORD`는 Cloudflare Secret으로 설정합니다.
- D1 바인딩 이름은 `DB`입니다.
- 관리자 API는 로그인 세션 없이는 쓰기/수정/삭제할 수 없습니다.
- 운영 전 강력하고 고유한 관리자 비밀번호를 사용하세요.
