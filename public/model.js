export const spaces = {
  bed: {
    name: 'ベッドの部屋',
    icon: 'bed',
    photo: 'bed.webp',
    photoAlt: '木目の壁と穏やかな照明のある、ベッドを置いた一人用の部屋',
    wish: '横になって休みたい',
    description: '一人用のベッドで、横になってひと休み。',
    features: [
      '一人用ベッド',
      '廊下を歩く音や外の音が聞こえる場合があります。',
      '枕元を照らす暖色の照明',
      '室内は廊下から直接見えにくい配置です。',
      '一人で過ごせる部屋です。',
    ],
  },
  cat: {
    name: '猫のいる部屋',
    icon: 'cat',
    photo: 'cat.webp',
    photoAlt: '木目の室内で、窓辺に猫がくつろいでいる部屋',
    wish: '猫のそばでゆっくりしたい',
    description: '猫が過ごす空間で、思い思いの時間を。',
    features: [
      '椅子、猫用のベッドと遊び場',
      '猫の鳴き声や足音が聞こえることがあります。',
      '窓からの自然光と暖色の照明',
      '座席から窓辺や猫の過ごす様子を見られます。',
      '利用者は一人ずつ入室できます。',
    ],
  },
  cushion: {
    name: 'クッションの部屋',
    icon: 'cushion',
    photo: 'cushion.webp',
    photoAlt: 'マットと大小のクッションを置いた、やわらかな光の部屋',
    wish: 'クッションにもたれてくつろぎたい',
    description: 'クッションやマットで、好きな姿勢でくつろげます。',
    features: [
      '大小のクッション、床マット',
      '静かに過ごせる配置です。周囲の生活音が聞こえる場合があります。',
      '壁を照らすやわらかな間接照明',
      '床に座る位置は廊下から直接見えにくい配置です。',
      '一人で過ごせる部屋です。',
    ],
  },
};

export const spaceTypes = Object.keys(spaces);

export function seedDemo() {
  const now = Date.now();
  return {
    containers: [
      { id: 'demo-bed-1', type: 'bed', capacity: 1, occupied: 1, updatedAt: now },
      { id: 'demo-bed-2', type: 'bed', capacity: 1, occupied: 0, updatedAt: now },
      { id: 'demo-bed-3', type: 'bed', capacity: 1, occupied: 0, updatedAt: now },
      { id: 'demo-cat-1', type: 'cat', capacity: 1, occupied: 1, updatedAt: now },
      { id: 'demo-cushion-1', type: 'cushion', capacity: 1, occupied: 1, updatedAt: now },
      { id: 'demo-cushion-2', type: 'cushion', capacity: 1, occupied: 0, updatedAt: now },
    ],
    surveys: [
      { used: 'cat', wanted: 'cat', rating: 5 },
      { used: 'bed', wanted: 'cat', rating: 4 },
      { used: 'cushion', wanted: 'cat', rating: 5 },
      { used: 'cat', wanted: 'cat', rating: 4 },
      { used: 'cat', wanted: 'cat', rating: 5 },
      { used: 'cushion', wanted: 'cat', rating: 4 },
      { used: 'bed', wanted: 'bed', rating: 5 },
      { used: 'bed', wanted: 'bed', rating: 4 },
      { used: 'cat', wanted: 'bed', rating: 4 },
      { used: 'cushion', wanted: 'cushion', rating: 5 },
    ],
  };
}

export function roomStatus(occupied) {
  return occupied ? ['利用中', 'full'] : ['空き', ''];
}

export function status(capacity, occupied) {
  if (!capacity) return ['利用停止', 'closed'];
  if (capacity === occupied) return ['全室利用中', 'full'];
  if (occupied / capacity >= 0.75) return ['残りわずか', 'busy'];
  return ['空室あり', ''];
}

export function totals(rooms) {
  const result = { capacity: 0, occupied: 0 };
  for (const room of rooms) {
    result.capacity += room.capacity;
    result.occupied += room.occupied;
  }
  return result;
}

export function analytics(surveys, rooms) {
  const count = surveys.length;
  const demand = Object.fromEntries(spaceTypes.map(type => [type, 0]));
  let score = 0;
  for (const answer of surveys) {
    demand[answer.wanted]++;
    score += answer.rating;
  }

  const peak = Math.max(...Object.values(demand));
  const candidates = spaceTypes.filter(type => demand[type] === peak && demand[type] / count >= 0.4);
  const expand = count < 5 ? [] : candidates.filter(type => {
    const { capacity, occupied } = totals(rooms.filter(room => room.type === type));
    return demand[type] > capacity || occupied / capacity >= 0.75;
  });
  return { count, demand, average: count ? (score / count).toFixed(1) : '—', expand };
}
