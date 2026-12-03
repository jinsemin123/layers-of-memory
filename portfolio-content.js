const figure = (file, caption, enlarge = false) => ({ file, caption, enlarge });
const text = (...paragraphs) => ({ paragraphs });
const section = (heading, ...paragraphs) => ({ heading, paragraphs });
const figures = (height, ...images) => ({ height, images });

export const portfolios = {
  1: {
    topic: 'HISTORY',
    pages: [{
      label: 'PROLOGUE', title: '시간 속의 진해',
      blocks: [{ timeline: [
        [figure('prologue-1910s', '1910s 시대 자료'), '1910s — 근대 계획도시의 형성', '중앙광장을 중심으로 방사형 도로체계가 형성되며 근대 계획도시의 골격이 마련되었다. 이 도시 구조는 진해의 독특한 공간적 특성의 기반이 되었다.'],
        [figure('prologue-1950s', '1950s 시대 자료'), '1950s — 시가지의 확장', '광복 이후에도 방사형 도로체계와 근대건축물이 유지되었다. 중원을 중심으로 형성된 도시공간은 진해 원도심의 기반으로 자리 잡았다.'],
        [figure('prologue-2020s', '2020s 시대 자료'), '2020s — 역사와 현대의 공존', '도시가 변화하는 가운데 기존 도시 구조와 근대건축물이 남아 역사적 정체성을 이어간다. 서로 다른 시대의 건축물이 한 도시에 공존한다.']
      ] }]
    }, {
      label: 'PERSPECTIVE', title: '소식의 전달에서 기억의 공유로',
      blocks: [
        figures(410, figure('delivery', 'DELIVERY · 소식의 전달'), figure('record-share', 'RECORD & SHARE · 기억의 기록과 공유')),
        text('과거의 우체국은 사람과 사람 사이의 소식과 이야기를 전달하는 공간이었다. 진해의 역사와 함께해 온 우체국을 도시와 시민의 기억을 기록하고 다음 세대로 전달하는 공간으로 재해석한다.',
          '기존 우체국이 지닌 역사적 의미를 이어가며 시민의 일상과 경험을 기록하고 공유하는 새로운 역할을 부여한다.')
      ]
    }]
  },
  7: {
    topic: 'CONCEPT',
    pages: [{
      label: 'CONCEPT', title: '개인의 기억에서 도시의 역사로',
      blocks: [
        figures(455, figure('concept', '개인의 기억이 공동의 기억과 도시의 역사로 축적되는 과정')),
        text('도시의 역사는 특정한 사건이나 건축물과 함께 그곳에서 살아가는 시민들의 일상과 경험을 통해 만들어진다.',
          '오랜 시간 변화해 온 진해에는 시민 개개인이 간직해 온 다양한 이야기가 있다. 이러한 기억은 사진과 글, 일상의 흔적을 통해 기록으로 남겨질 수 있다.',
          '시민이 자신의 기억을 기록하고 서로의 기록을 함께 열람하며 공유하는 공간을 계획했다. 개인의 경험은 도시의 역사를 구성하는 하나의 기록이 된다.')
      ]
    }, {
      label: 'MEMORY ARCHIVE', title: '기억의 생산, 공유 그리고 보존',
      blocks: [
        section('PRODUCTION — 기록의 생산', '시민은 기록의 생산 주체가 되어 자신의 일상과 경험을 사진, 글, 이야기 등 다양한 형태로 기록한다.'),
        section('SHARING — 기록의 공유', '별관은 다양한 기록을 전시하고 공유하는 공간으로 활용된다. 시민은 서로의 경험을 열람하며 개인의 기억을 공동의 기억으로 확장한다. 중앙광장도 기억을 공유하는 공간으로 계획했다.'),
        section('PRESERVATION — 기록의 보존', '기존 우체국 본관은 축적된 기록을 보존하는 공간으로 활용된다. 건축물의 물리적 보존에서 그 안에 담기는 기억과 이야기까지 보존의 범위를 넓힌다.'),
        text('개인의 기억이 공동의 기억으로 확장되고 도시의 역사로 축적되는 과정을 공간으로 구현한다.')
      ]
    }]
  },
  10: {
    topic: 'PROCESS',
    pages: [{
      label: 'MASS PROCESS', title: '건축적 재해석',
      blocks: [{ process: [
        [figure('mass-preservation', '01. PRESERVATION — 보존 및 철거'), '본관의 역사적 가치를 보존하고 신관의 구조와 기능을 검토해 유지 및 철거 영역을 설정했다.'],
        [figure('mass-alignment', '02. ALIGNMENT — 도시 구조 반영'), '진해의 방사형 도로체계와 대지 방향을 반영해 별관의 매스를 형성했다.'],
        [figure('mass-transformation', '03. TRANSFORMATION — 형태 재해석'), '산 방향으로 시야를 확보하고 주변 환경과 기존 본관의 지붕 흐름을 고려해 매스의 높이와 형태를 조정했다.'],
        [figure('mass-connection', '04. CONNECTION — 매스의 연결'), '분리된 매스를 연결하고 본관의 지붕 흐름을 반영해 서로 다른 시대의 건축물이 연속된 형태로 읽히도록 했다.']
      ] }]
    }, {
      label: 'SPATIAL ORGANIZATION', title: '공간의 구성과 연결',
      blocks: [
        figures(280, figure('site-plan', 'SITE PLAN · 배치 계획', true)),
        text('기존 본관을 보존하면서 새 건축물과 중앙광장을 배치했다. 중앙광장은 본관과 새 건축물을 연결하며 시민의 접근과 활동을 받아들인다.'),
        figures(280, figure('iso-view', 'ISO VIEW · 공간의 연속성')),
        text('지붕과 외부공간의 흐름이 서로 다른 시대의 건축물을 이어 준다. 주변 도시환경과 대지의 방향을 반영한 매스는 본관의 역사적 가치를 유지하면서 새로운 공간 경험을 제공한다.')
      ]
    }]
  },
  16: {
    topic: 'ARCHITECTURE',
    pages: [{
      label: 'ARCHITECTURAL DRAWINGS', title: '기억을 담는 공간',
      blocks: [
        section('FLOOR PLAN — 평면 계획', '본관은 축적된 기억을 보존하고, 새 건축물은 우체국 기능과 함께 시민의 기록 생산 및 공유 활동을 수용한다.'),
        figures(195, figure('floor-plan-1', '패널 평면도 ①', true), figure('floor-plan-2', '패널 평면도 ②', true)),
        figures(195, figure('floor-plan-3', '패널 평면도 ③', true), figure('floor-plan-4', '패널 평면도 ④', true)),
        section('SECTION — 단면 계획', '연속적으로 변화하는 지붕과 공간 높이는 서로 다른 매스를 시각적으로 연결한다.'),
        figures(235, figure('section', '패널 단면도', true))
      ]
    }, {
      label: 'FINAL ARCHITECTURE', title: 'MEMORY ARCHIVE', subtitle: 'From Personal Memories to Urban History',
      blocks: [
        figures(320, figure('aerial', '메인 조감도', true)),
        figures(185, figure('perspective-1', '최종 투시도 ①', true), figure('perspective-2', '최종 투시도 ②', true)),
        text('진해우체국의 보존을 건축물에서 그 안에 담기는 시민의 기억과 이야기까지 넓힌다.',
          '소식을 전달하던 우체국은 시민의 기억을 기록하고 공유하며 다음 세대로 전달하는 공간이 된다. 과거의 기록과 현재의 경험이 연결되고, 시간이 흐르며 새로운 기억이 축적된다.'),
        section('개인의 기억에서 도시의 역사로.')
      ]
    }]
  }
};
