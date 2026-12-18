export const spaces = {
  private: {
    name: '半個室',
    icon: 'door',
    wish: '一人で静かに過ごしたい',
    description: '仕切りのある席で、一人の時間を。',
    features: [
      '一人用チェア、小さなテーブル',
      '会話が届きにくい配置。生活音は聞こえます。',
      '手元を照らす暖色の照明',
      '仕切りで座った位置の視線を遮ります。',
      '入口は開放型です。遮音・施錠設備はありません。',
    ],
  },
  lounge: {
    name: '共有ラウンジ',
    icon: 'sofa',
    wish: '人の気配を感じながら休みたい',
    description: '人の気配を感じながら、ゆったりと。',
    features: [
      'ソファ、共用テーブル、椅子',
      '利用者の会話や出入りの音があります。',
      '窓からの自然光と暖色照明',
      '座席間にゆとりがあります。',
      '共用エリアです。会話は周囲に聞こえる場合があります。',
    ],
  },
  deck: {
    name: '屋外デッキ',
    icon: 'leaf',
    wish: '外の空気に触れたい',
    description: '風や緑を感じながら、ひと休み。',
    features: [
      '木のデッキ、ベンチ',
      '風や周辺の環境音が聞こえます。',
      '屋外の自然光。一部に日陰があります。',
      '開放的で、周囲から見える場所です。',
      '共用の屋外スペースです。天候により利用できない場合があります。',
    ],
  },
};

export const spaceTypes = Object.keys(spaces);

export function seedDemo() {
  const now = Date.now();
  return {
    containers: [
      { id: 'demo-private', type: 'private', capacity: 4, occupied: 1, updatedAt: now },
      { id: 'demo-lounge', type: 'lounge', capacity: 8, occupied: 4, updatedAt: now },
      { id: 'demo-deck', type: 'deck', capacity: 4, occupied: 1, updatedAt: now },
    ],
    surveys: [
      ...Array.from({ length: 8 }, (_, i) => ({
        used: i % 2 ? 'lounge' : 'private',
        wanted: 'private',
        rating: i % 2 ? 4 : 5,
      })),
      { used: 'lounge', wanted: 'lounge', rating: 4 },
      { used: 'deck', wanted: 'deck', rating: 5 },
    ],
  };
}

export function status(capacity, occupied) {
  if (!capacity) return ['利用停止', 'closed'];
  if (capacity === occupied) return ['満席', 'full'];
  if (occupied / capacity >= 0.75) return ['残りわずか', 'busy'];
  return ['空きあり', ''];
}

export function totals(containers) {
  const result = { capacity: 0, occupied: 0 };
  for (const container of containers) {
    result.capacity += container.capacity;
    result.occupied += container.occupied;
  }
  return result;
}

export function analytics(surveys, containers) {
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
    const { capacity, occupied } = totals(containers.filter(container => container.type === type));
    return capacity === 0 || occupied / capacity >= 0.75 || demand[type] > capacity;
  });
  return { count, demand, average: count ? (score / count).toFixed(1) : '—', expand };
}
