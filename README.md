# MP3 플레이어 (웹앱 / PWA)

`mp3/` 폴더의 파일을 목록으로 보여주고, 누르면 바로 재생하는 휴대폰용 플레이어입니다.
앱스토어 없이 **링크 하나로 안드로이드·아이폰 모두 홈 화면에 아이콘으로 설치**됩니다.

## 기능
- 곡 목록 터치 → 재생 / 큰 재생·일시정지 버튼, 이전·다음, 15초 앞뒤 이동, 재생 위치 바
- 재생 속도(1·1.25·1.5·0.75배), 반복(안 함·전체·한 곡)
- 잠금화면·이어폰 버튼으로 조작 (Media Session)
- 마지막으로 듣던 곡과 위치 기억 → 다시 열면 이어 듣기
- 한 번 재생한 곡은 폰에 자동 저장 → 이후 **인터넷 없이 재생**

## 곡 추가·변경
1. `mp3/` 폴더에 mp3 파일을 넣거나 뺀다 (파일명이 곧 제목, `_`는 띄어쓰기로 표시)
2. `node scripts/build-playlist.mjs` 실행 → `tracks.json` 갱신
3. 다시 배포 → 폰에서 앱을 다시 열면 반영

## 배포 (HTTPS 필수)
정적 파일만 있으므로 아무 정적 호스팅에 올리면 됩니다. 예: GitHub Pages
```bash
git init && git add . && git commit -m "mp3 player"
gh repo create mp3player --public --source . --push
gh api -X POST repos/{owner}/mp3player/pages -f "source[branch]=main" -f "source[path]=/"
# → https://<아이디>.github.io/mp3player/
```

## 폰에 설치하는 법 (사용자 안내용)
- **안드로이드 (Chrome)**: 링크 열기 → 위쪽 노란 **“홈 화면에 설치”** 버튼 → 설치
  (버튼이 안 보이면 Chrome 메뉴 ⋮ → “홈 화면에 추가”)
- **아이폰 (Safari로 열어야 함)**: 링크 열기 → 아래 **공유 버튼** → **“홈 화면에 추가”**
- 이후 홈 화면의 아이콘을 눌러 재생

## 로컬 테스트
```bash
npx http-server -p 8765 -c-1 .
```

## 파일 구성
| 파일 | 역할 |
|---|---|
| `index.html`, `style.css`, `app.js` | 화면과 재생 로직 |
| `sw.js` | 오프라인 저장·재생 (아이폰용 Range 응답 처리 포함) |
| `manifest.webmanifest`, `icons/` | 홈 화면 설치 정보와 아이콘 |
| `tracks.json` | 재생 목록 (스크립트가 생성) |
| `scripts/build-playlist.mjs` | 재생 목록 생성 + 한글 파일명 정규화(NFC) |
| `scripts/make-icons.py` | 아이콘 생성 |
