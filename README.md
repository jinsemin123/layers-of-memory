# LAYERS OF MEMORY — 기억의 지층

진해우체국 리모델링의 설계 개념을 대칭형 기록 보관실로 표현한 웹사이트입니다. 중앙의 1, 7, 10, 16번 서랍을 선택해 가까이 보고 열고 닫을 수 있습니다.

## 내 컴퓨터에서 열기

1. 이 저장소의 파일을 컴퓨터에 내려받습니다. GitHub에 최신 파일이 올라가 있다면 **Code → Download ZIP**을 누른 뒤 압축을 풉니다.
2. 압축을 푼 폴더에서 `index.html`과 `assets` 폴더가 같은 위치에 있는지 확인합니다.
3. 해당 폴더를 터미널에서 열고 아래 명령을 붙여 넣습니다. Python 3가 필요합니다.

   macOS

   ```sh
   python3 -m http.server 8765 --bind 127.0.0.1
   ```

   Windows PowerShell

   ```powershell
   py -m http.server 8765 --bind 127.0.0.1
   ```

4. 터미널을 켜 둔 상태로 Chrome 또는 Edge 주소창에서 **http://127.0.0.1:8765/** 를 엽니다. 모듈을 불러오려면 HTTP 주소에서 열어야 합니다.
5. **기록 열람하기**를 누르면 HISTORY부터 시작합니다. 1, 7, 10, 16번 서랍을 직접 누르면 카메라가 해당 서랍으로 이동합니다. 다른 서랍을 선택하면 열린 서랍이 완전히 닫힌 뒤 카메라가 이동합니다. 서랍이 열리면 서류철이 반대편으로 이동해 빈 종이가 펼쳐집니다. 하단 화살표나 좌우 방향키로 이전·다음 서랍을 읽을 수 있습니다. **서류철 닫기** 또는 Esc를 누르면 서류철을 먼저 넣은 뒤 서랍이 닫히며 정면으로 돌아옵니다. 키보드에서는 Tab으로 서랍에 이동한 뒤 Enter를 누릅니다. **공간만 보기**로 소개 표시를 전환할 수 있습니다.
6. 다 보고 나면 터미널에서 **Ctrl+C**를 눌러 서버를 끕니다.

Windows에서 폴더를 터미널로 열려면 탐색기에서 해당 폴더를 연 뒤 주소창에 `powershell`을 입력하고 Enter를 누릅니다. macOS에서는 터미널에 `cd `를 입력한 뒤 Finder에서 해당 폴더를 터미널 창으로 끌어다 놓고 Return을 누릅니다.

## GitHub Pages에서 열기

1. `index.html`, `style.css`, `room.js`, `archive-scene.js`, `archive-labels.js`, `photo-projection.js`, `drawer-scene.js`, `assets/`, `vendor/`, `.nojekyll`을 GitHub 저장소의 같은 브랜치 최상위에 둡니다.
2. 저장소의 **Settings → Pages**에서 **Source → Deploy from a branch**를 선택합니다.
3. 파일을 올린 브랜치와 **/(root)** 를 선택하고 **Save**를 누릅니다.
4. 배포가 끝나면 Pages 설정에 표시되는 **Visit site**를 누릅니다.

HTML, CSS와 저장소에 포함된 Three.js로 실행됩니다. 탐색과 서랍 개폐에는 WebGL이 필요합니다. A안 이미지가 담고 있는 구도 안에서 시점을 이동할 수 있습니다. 빌드 단계, API 키, 백엔드가 필요하지 않습니다.
