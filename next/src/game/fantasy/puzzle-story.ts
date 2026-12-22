// 2026 한 해를 돌아보며: 2026년 우승 이야기 (판을 완성한 뒤 그림을 누르면 나온다). 경기 결과는 data/results-2026.json · 월즈 결승은 기사로 확인
export interface PuzzleStory {
  /** 우승팀 · 대회 이름 · 날짜와 장소 · MVP (mvpOf: 이름표, 없으면 '결승 MVP') */
  title: string; sub: string; when: string; mvp?: string; mvpOf?: string;
  /** 문단 */
  text: string[];
  /** 우승까지의 길: [라운드, 상대, 스코어, 이겼나] */
  path: [string, string, string, boolean?][];
  pathTitle: string;
}

export const STORY: Record<'fs' | 'ewc' | 'msi' | 'worlds', PuzzleStory> = {
  fs: {
    title: 'BLG, 첫 국제대회 우승', sub: '2026 퍼스트 스탠드', when: '3월 22일 · 브라질 상파울루', mvp: 'Bin',
    text: [
      '시작은 아슬아슬했다. 첫 경기부터 BNK FEARX와 풀세트까지 갔고, 3 대 2로 겨우 이겼다.',
      '그 뒤로는 달랐다. G2와 JDG를 상대로 한 세트도 내주지 않고 결승에 올랐다.',
      '결승에서 다시 만난 G2를 3 대 1로 꺾었다. 늘 국제대회 문턱에서 멈췄던 BLG가 처음으로 든 국제대회 트로피였다. Viper는 퍼스트 스탠드를 2년 연속 우승한 첫 선수가 됐다.',
    ],
    pathTitle: '우승까지의 길',
    path: [['그룹', 'BNK FEARX', '3 - 2', true], ['그룹', 'G2 Esports', '3 - 0', true], ['4강', 'JD Gaming', '3 - 0', true], ['결승', 'G2 Esports', '3 - 1', true]],
  },
  ewc: {
    title: '디플러스 기아, 아무도 예상 못 한 우승', sub: '2026 e스포츠 월드컵', when: '7월 19일 · 프랑스 파리', mvp: 'Smash', mvpOf: '대회 MVP',
    text: [
      '첫 경기부터 AG.AL에게 졌다. 하지만 패자조에서 FURIA와 G2를 한 세트도 내주지 않고 꺾으며 8강에 올랐다.',
      '8강에서는 BLG, 4강에서는 젠지를 만났다. 모두가 강팀의 승리를 점쳤지만, 디플러스 기아는 두 경기를 모두 2 대 1로 이겼다.',
      '결승 상대는 홈 팬의 응원을 등에 업은 프랑스 팀 카르민 코프. 디플러스 기아는 3 대 0으로 끝냈다. 2020년 이후 6년 만에 든 큰 국제대회 트로피였고, Smash는 자신의 생일에 우승과 대회 MVP를 함께 받았다.',
    ],
    pathTitle: '우승까지의 길',
    path: [['그룹', "Anyone's Legend", '0 - 1', false], ['그룹', 'FURIA', '2 - 0', true], ['그룹', 'G2 Esports', '2 - 0', true], ['8강', 'Bilibili Gaming', '2 - 1', true], ['4강', '젠지', '2 - 1', true], ['결승', 'Karmine Corp', '3 - 0', true]],
  },
  msi: {
    title: '한화생명, 대전에서 이룬 첫 MSI 우승', sub: '2026 MSI', when: '7월 12일 · 대한민국 대전', mvp: 'Zeus',
    text: [
      '한화생명은 두 경기를 모두 3 대 0으로 이기며 올라갔다. 하지만 그해 가장 강했던 BLG에게 1 대 3으로 지며 벼랑 끝에 몰렸다.',
      '한 번 더 지면 끝인 경기에서 LYON을 3 대 2로 꺾고 살아남았다. 결승 상대는 다시 BLG였다.',
      '첫 세트를 이기고 두 세트를 내리 내줬지만, 남은 두 세트를 모두 가져오며 3 대 2로 뒤집었다. 창단 첫 MSI 우승이자, 모든 대회 우승을 노리던 BLG의 꿈을 멈춰 세운 승리였다.',
    ],
    pathTitle: '우승까지의 길',
    path: [['1라운드', 'Team Secret Whales', '3 - 0', true], ['2라운드', 'G2 Esports', '3 - 0', true], ['4라운드', 'Bilibili Gaming', '1 - 3', false], ['4라운드', 'LYON', '3 - 2', true], ['결승', 'Bilibili Gaming', '3 - 2', true]],
  },
  worlds: {
    title: 'BLG, 마침내 소환사의 컵', sub: '2026 월드 챔피언십', when: '11월 · 미국 뉴욕', mvp: 'Knight',
    text: [
      '첫 경기에서 MKOI에게 졌고, 네 번째 경기에서는 TES에게 졌다. 한 번만 더 지면 탈락이었다.',
      '마지막 경기 상대는 MSI 결승에서 자신들을 울린 한화생명. BLG는 2 대 0으로 되갚고 8강에 올랐다. 그 뒤 디플러스 기아를 3-0, 월즈 3연속 우승팀 T1을 3 대 1로 넘었다.',
      '결승에서는 젠지에게 첫 세트를 내줬다. 하지만 53분이 넘는 2세트를 이겨 흐름을 바꿨고, 내리 세 세트를 따내며 3 대 1로 끝냈다. 창단 첫 월즈 우승, 그리고 4년 동안 이어진 LCK의 월즈 우승 행진을 끝낸 순간이었다.',
    ],
    pathTitle: '우승까지의 길',
    path: [['스위스 1', 'Movistar KOI', '0 - 1', false], ['스위스 2', 'Team Liquid', '1 - 0', true], ['스위스 3', 'Karmine Corp', '1 - 0', true], ['스위스 4', 'Top Esports', '1 - 2', false], ['스위스 5', '한화생명', '2 - 0', true], ['8강', '디플러스 기아', '3 - 0', true], ['4강', 'T1', '3 - 1', true], ['결승', '젠지', '3 - 1', true]],
  },
};
