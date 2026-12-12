// mp3 폴더를 읽어 tracks.json 을 만들고, 서비스워커 캐시 버전을 갱신합니다.
// 사용법: mp3 폴더에 파일을 넣은 뒤  node scripts/build-playlist.mjs
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const dir = path.join(root, 'mp3');

// macOS 는 한글 파일명을 NFD(자모 분리)로 저장하는 경우가 있어 웹 서버/폰에서 깨질 수 있음 → NFC 로 통일
for (const name of fs.readdirSync(dir)) {
  const nfc = name.normalize('NFC');
  if (nfc !== name) {
    const tmp = path.join(dir, `.__tmp_${Date.now()}`);
    fs.renameSync(path.join(dir, name), tmp);
    fs.renameSync(tmp, path.join(dir, nfc));
    console.log('파일명 정규화:', nfc);
  }
}

const files = fs.readdirSync(dir)
  .filter(f => /\.mp3$/i.test(f) && !f.startsWith('.'))
  .sort((a, b) => a.localeCompare(b, 'ko', { numeric: true }));

const tracks = files.map(f => {
  const stat = fs.statSync(path.join(dir, f));
  return {
    title: f.replace(/\.mp3$/i, '').replace(/_/g, ' '),
    file: 'mp3/' + encodeURIComponent(f),
    size: stat.size,
  };
});

fs.writeFileSync(path.join(root, 'tracks.json'), JSON.stringify(tracks, null, 2) + '\n');

// 앱 파일 + 재생목록 내용으로 버전 해시 → sw.js 의 VERSION 갱신 (폰에 새 버전 반영)
const h = crypto.createHash('sha1');
for (const f of ['index.html', 'app.js', 'style.css', 'manifest.webmanifest', 'tracks.json']) {
  const p = path.join(root, f);
  if (fs.existsSync(p)) h.update(fs.readFileSync(p));
}
const version = h.digest('hex').slice(0, 8);
const swPath = path.join(root, 'sw.js');
const sw = fs.readFileSync(swPath, 'utf8').replace(/const VERSION = '[^']*';/, `const VERSION = '${version}';`);
fs.writeFileSync(swPath, sw);

console.log(`트랙 ${tracks.length}개 → tracks.json, sw 버전 ${version}`);
