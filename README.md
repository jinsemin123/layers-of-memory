# LAYERS OF MEMORY — 기억의 지층

진해우체국 리모델링의 설계 개념을 3D 기록 보관실로 표현한 웹사이트입니다. 9개의 올리브색 캐비닛과 36개의 서랍, 크라프트지 서류철이 꽂힌 선반을 둘러볼 수 있습니다. 서랍의 연도와 분류명은 공간 연출을 위한 예시입니다.

## 내 컴퓨터에서 열기

1. 이 저장소의 파일을 컴퓨터에 내려받습니다. GitHub에 최신 파일이 올라가 있다면 **Code → Download ZIP**을 누른 뒤 압축을 풉니다.
2. 압축을 푼 폴더에서 `index.html`과 `vendor` 폴더가 같은 위치에 있는지 확인합니다.
3. 해당 폴더를 터미널에서 열고 아래 명령을 붙여 넣습니다. Python 3가 필요합니다.

   macOS

   ```sh
   python3 -m http.server 8765 --bind 127.0.0.1
   ```

   Windows PowerShell

   ```powershell
   py -m http.server 8765 --bind 127.0.0.1
   ```

4. 터미널을 켜 둔 상태로 Chrome 또는 Edge 주소창에서 **http://127.0.0.1:8765/** 를 엽니다. `index.html`을 더블클릭하면 브라우저의 보안 제한으로 JavaScript 모듈이 로드되지 않을 수 있습니다.
5. 화면을 드래그하거나 방향키를 눌러 양쪽 벽을 둘러봅니다. **공간만 보기**를 누르면 소개 문구가 숨겨집니다. **처음 시점**을 누르면 카메라가 시작 위치의 방향으로 돌아옵니다.
6. 다 보고 나면 터미널에서 **Ctrl+C**를 눌러 서버를 끕니다.

Windows에서 폴더를 터미널로 열려면 탐색기에서 해당 폴더를 연 뒤 주소창에 `powershell`을 입력하고 Enter를 누릅니다. macOS에서는 터미널에 `cd `를 입력한 뒤 Finder에서 해당 폴더를 터미널 창으로 끌어다 놓고 Return을 누릅니다.

## GitHub Pages에서 열기

1. `index.html`, `style.css`, `room.js`, `vendor/`, `.nojekyll`을 GitHub 저장소의 같은 브랜치 최상위에 둡니다.
2. 저장소의 **Settings → Pages**에서 **Source → Deploy from a branch**를 선택합니다.
3. 파일을 올린 브랜치와 **/(root)** 를 선택하고 **Save**를 누릅니다.
4. 배포가 끝나면 Pages 설정에 표시되는 **Visit site**를 누릅니다.

HTML, CSS, JavaScript와 저장소에 포함된 Three.js로 실행됩니다. 빌드 단계, API 키, 백엔드가 필요하지 않습니다.
