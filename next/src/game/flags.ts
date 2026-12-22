// 옮기는 중에만 쓰는 표시 (3.0.0 7단계): 어떤 모듈이 새것으로 들어왔는지.
//   앞서 옮긴 모듈이 '아직 옛 파일인 객체'를 감싸던 것을, 그 객체의 모듈이 들어오면 거기서 한 벌로 펴고 앞 모듈은 감싸지 않는다
//   (예: contract.install2의 Market.free/write 감싸기 → flags.market이면 market 모듈의 free/write가 맡는다). 다 옮기면 지운다
export const flags: Record<string, boolean> = {};

// Squad.apply 바깥 겹(옛 genmove · prospect · fantasy)을 선수단 모듈에서 한 벌로 펴도 되는지: 그 사이에 감싸던 옛 파일(life · staffc · contract)이 모두 새것일 때만
//   (하나라도 옛 파일이면 그 파일의 감싸기가 바깥에 생겨 순서가 뒤집히므로 옛 방식대로 감싼다)
export const flatSquad = () => !!(flags.squad && flags.life && flags.staff && flags.contract);

// Season.recordSeries 바깥 겹(옛 lockerui → newsgen → meta2 → actlog)을 시즌 모듈에서 한 벌로 펴도 되는지: 네 파일과 시즌이 모두 새것일 때만
export const flatSeries = () => !!(flags.season && flags.news && flags.meta && flags.pages && flags.shell);
