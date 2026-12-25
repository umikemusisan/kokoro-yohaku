import { locations } from './location-data.js';

export const spaces = {
  study: {
    name: '自習スペース',
    icon: 'study',
    photo: 'study.webp',
    photoAlt: '木目のデスクと一人用チェアのある自習スペース',
    wish: '静かに自習や作業をしたい',
    description: '机に向かって、読書や勉強に集中できる空間です。',
    features: [
      '一人用デスク、椅子、手元灯',
      '室内で一人で作業できます。外の生活音が聞こえる場合があります。',
      '机の上を照らす手元灯があります。',
      '机に向かった位置は通路から直接見えにくい配置です。',
      '一人用の部屋です。',
    ],
  },
  cushion: {
    name: 'クッション',
    icon: 'cushion',
    photo: 'cushion.webp',
    photoAlt: 'マットと大小のクッションを置いた部屋',
    wish: 'クッションにもたれてくつろぎたい',
    description: 'クッションやマットで、好きな姿勢でくつろげます。',
    features: [
      '大小のクッション、床マット',
      '静かに過ごせる配置です。周囲の生活音が聞こえる場合があります。',
      'やわらかな間接照明',
      '床に座る位置は通路から直接見えにくい配置です。',
      '一人用の部屋です。',
    ],
  },
  bed: {
    name: 'ベッド',
    icon: 'bed',
    photo: 'bed.webp',
    photoAlt: '木目の壁と穏やかな照明のある、一人用ベッドの部屋',
    wish: '横になって休みたい',
    description: '一人用のベッドで、横になってひと休みできます。',
    features: [
      '一人用ベッド',
      '通路から離れた配置です。外の音が聞こえる場合があります。',
      '枕元を照らす暖色の照明',
      'ベッドは通路から直接見えにくい配置です。',
      '一人用の部屋です。',
    ],
  },
  animal: {
    name: '動物',
    icon: 'animal',
    photo: 'animal.webp',
    photoAlt: '木目の室内で、窓辺に小さな動物がくつろいでいる部屋',
    wish: '動物のそばで過ごしたい',
    description: '動物が過ごす空間で、ゆっくりと過ごせます。',
    features: [
      '一人用の座席、動物用の休憩場所',
      '動物の鳴き声や足音が聞こえることがあります。',
      '窓からの自然光と暖色の照明',
      '座席から動物の過ごす様子を見られます。',
      '利用者は一人ずつ入室できます。',
    ],
  },
  exercise: {
    name: '運動',
    icon: 'exercise',
    photo: 'exercise.webp',
    photoAlt: '運動マットとストレッチ用具を置いた一人用の部屋',
    wish: '軽く体を動かしたい',
    description: 'ストレッチなど、自分のペースで体を動かせる空間です。',
    features: [
      '運動マット、軽いストレッチ用具',
      '足音やマットを動かす音が聞こえることがあります。',
      '床全体を見渡せる照明',
      '運動する位置は通路から直接見えにくい配置です。',
      '一人用の部屋です。',
    ],
  },
};

export const spaceTypes = Object.keys(spaces);
export const maxColumn = 19;
export const maxIdeaLength = 24;
export const defaultLocationId = 'tsuruma';

const occupiedAtStart = {
  tsuruma: ['bed', 'animal'],
  meijo: ['study'],
  hisaya: ['study', 'bed', 'exercise'],
  morikoro: [],
};

export function assertLocationId(locationId) {
  if (!locations.some(location => location.id === locationId)) {
    throw new Error('候補の設置場所を選んでください。');
  }
}

const customSpace = {
  icon: 'cushion',
  description: 'アンケートの提案をもとに追加した部屋です。',
  features: [
    '設備は部屋の提案内容に応じて決まります。',
    '音の特徴は部屋ごとに異なります。',
    '照明は部屋ごとに異なります。',
    '室内の配置は部屋ごとに異なります。',
    '一人用の部屋です。',
  ],
};

export function spaceFor(room) {
  return spaceTypes.includes(room.type) ? spaces[room.type] : {
    ...customSpace,
    name: room.label || '提案された部屋',
  };
}

export function roomId(level, column) {
  return `L${level}C${column}`;
}

export function validSlot(slot) {
  return slot != null && (slot.level === 0 || slot.level === 1)
    && Number.isInteger(slot.column) && slot.column >= 0 && slot.column <= maxColumn;
}

export function availableSlots(rooms) {
  const ground = rooms.filter(room => room.level === 0).sort((a, b) => a.column - b.column);
  if (!ground.length) return [{ level: 0, column: 0 }];

  const upperColumns = new Set(rooms.filter(room => room.level === 1).map(room => room.column));
  const left = ground[0].column - 1;
  const right = ground.at(-1).column + 1;
  return [
    ...[left, right].filter(column => column >= 0 && column <= maxColumn).map(column => ({ level: 0, column })),
    ...ground.filter(room => !upperColumns.has(room.column)).map(room => ({ level: 1, column: room.column })),
  ];
}

export function canRemoveRoom(rooms, room) {
  if (!room || room.occupied !== 0) return false;
  if (room.level === 1) return true;
  if (rooms.some(item => item.level === 1 && item.column === room.column)) return false;
  const ground = rooms.filter(item => item.level === 0);
  return !ground.some(item => item.column < room.column) || !ground.some(item => item.column > room.column);
}

function proposalName(value) {
  const label = typeof value === 'string' ? value.trim() : '';
  if (!label || /[\r\n]/.test(label) || [...label].length > maxIdeaLength) {
    throw new Error(`提案された部屋の名前を${maxIdeaLength}文字以内で入力してください。`);
  }
  return label;
}

export function newRoom(type, slot, label = '') {
  if (!validSlot(slot)) throw new Error('空いている追加位置を選んでください。');
  const { level, column } = slot;
  const room = { type, level, column, capacity: 1, occupied: 0 };
  if (type === 'custom') return { ...room, label: proposalName(label) };
  if (!spaceTypes.includes(type)) throw new Error('追加する部屋の種類を選んでください。');
  return room;
}

export function surveyResponse({ used, wanted, rating, idea }) {
  if ((!spaceTypes.includes(used) && used !== 'custom')
    || (!spaceTypes.includes(wanted) && wanted !== 'other')
    || !Number.isInteger(rating) || rating < 1 || rating > 5) {
    throw new Error('選んだ部屋と評価を確認してください。');
  }
  const response = { used, wanted, rating };
  return wanted === 'other' ? { ...response, idea: proposalName(idea) } : response;
}

export function seedDemo(locationId = defaultLocationId) {
  assertLocationId(locationId);
  const occupiedTypes = occupiedAtStart[locationId];
  const now = Date.now();
  const wanted = [
    'bed', 'bed', 'bed', 'bed', 'bed', 'study',
    'study', 'cushion', 'animal', 'exercise', 'other', 'other',
  ];
  return {
    containers: spaceTypes.map((type, column) => ({
      ...newRoom(type, { level: 0, column }),
      id: roomId(0, column),
      occupied: occupiedTypes.includes(type) ? 1 : 0,
      updatedAt: now,
    })),
    surveys: wanted.map((type, index) => surveyResponse({
      used: spaceTypes[index % spaceTypes.length],
      wanted: type,
      rating: index % 2 ? 4 : 5,
      idea: '読書の部屋',
    })),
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
  const ideaCounts = new Map();
  let score = 0;
  for (const answer of surveys) {
    if (answer.wanted === 'other' && answer.idea) {
      const label = answer.idea.trim();
      if (label) ideaCounts.set(label, (ideaCounts.get(label) ?? 0) + 1);
    } else if (spaceTypes.includes(answer.wanted)) {
      demand[answer.wanted]++;
    }
    score += answer.rating;
  }

  const peak = Math.max(...Object.values(demand));
  const candidates = spaceTypes.filter(type => demand[type] === peak && demand[type] / count >= 0.4);
  const expand = count < 5 ? [] : candidates.filter(type => {
    const { capacity, occupied } = totals(rooms.filter(room => room.type === type));
    return demand[type] > capacity || occupied / capacity >= 0.75;
  });
  const ideas = [...ideaCounts]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'ja'));
  return { count, demand, average: count ? (score / count).toFixed(1) : '—', expand, ideas };
}
