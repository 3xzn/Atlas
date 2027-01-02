// Standalone browser ES module. No imports, Node APIs, randomness, or clock.
// Every node is synthetic. Coordinates are world coordinates around origin (0, 0).

const COL_W = 240; // > 190 world units
const ROW_H = 120; // > 85 world units
const SHAPES = ['tree', 'chain', 'hub', 'mesh'];

const STEMS = [
  '在样本规模扩大、观测噪声非平稳且测量口径并不完全一致的条件下，重复实验所支持的统计推断应在多大程度上让位于可解释的机制证据？',
  '当同一份历史文本在不同校勘传统中形成彼此冲突的版本链时，数字人文研究应依据何种证据层级区分作者意图、抄写偏差与后世重构？',
  '面对一个能够复现训练分布却在分布外持续失效的模型，我们应以预测精度、因果结构还是可反驳的解释作为衡量其科学理解的首要标准？',
  '若公共政策同时追求短期效率与代际公平，那么在福利评价函数缺少稳定参数时，何种程序性约束仍能为可复核的折中方案提供规范依据？',
  '在田野调查中，研究者的参与改变了社区原本的知识表达方式时，反思性记录如何避免把这种共同生成的过程误写为对外部事实的透明采集？',
  '当形式化证明依赖尚未被独立检验的计算程序时，数学共同体需要哪些可重复审计的证书，才能把机器验证的结果纳入既有的可信知识体系？',
  '如果把语言模型生成的长篇论证视为可供检验的学术假说，其引用链、反例敏感性与概念稳定性应满足哪些最低条件才值得进入同行评议？',
  '在跨学科合作中，两套看似相同的核心术语承载着不可通约的本体论承诺时，研究者应如何设计可追溯的转译规则而不抹平实质分歧？',
  '当长期追踪数据同时受到样本流失、测量工具更换与选择性报告的影响时，因果识别策略应如何公开其假设边界并给出可复算的敏感性分析？',
  '面对气候模型在区域尺度上的显著分歧，适应性决策应怎样组合多种情景、稳健性准则与阶段性学习，而不把概率加权误当作确定无疑的预报？',
  '在制度史研究中，零散档案的沉默与幸存者偏差同时存在时，研究者能否借助反事实推理重建行动者的选择空间，又应如何标明推测的强度？',
  '若一项认知实验的结果只在特定刺激材料、语言背景与分析管道下成立，那么开放数据与预注册需要细化到何种程度才足以支持真正可累积的证据？',
];

const DISCIPLINES = [
  '科学哲学',
  '数字史学',
  '认知科学',
  '规范伦理学',
  '知识社会学',
  '计算语言学',
];

const CONCEPTS = [
  '统计推断与机制证据的边界',
  '版本谱系与作者意图的区分',
  '分布外失效与可反驳解释',
  '代际公平与程序性约束',
  '反思性记录与共同生成的知识',
  '机器证明与可审计证书',
  '生成论证的引用链与反例敏感性',
  '跨学科术语的转译规则',
  '追踪数据的因果识别与敏感性',
  '区域气候分歧下的稳健决策',
  '档案沉默与反事实推测强度',
  '认知实验的可重复分析管道',
];

function padded(value, width = 6) {
  return String(value).padStart(width, '0');
}

function contentFor(index) {
  const number = padded(index + 1);
  const template = index % STEMS.length;
  const discipline = DISCIPLINES[template % DISCIPLINES.length];
  return {
    id: `q-${number}`,
    title: `【合成问题 ${number}】${STEMS[template]}`,
    body:
      `【合成题面】${discipline}的方法论练习，围绕“${CONCEPTS[template]}”梳理核心主张、` +
      `适用条件、反例与证据边界。本条为问路图谱布局与检索测试而合成，不指涉真实研究者、机构或调查数据。`,
    source: `【合成】问路学术问题样库·${discipline}卷·条目 ${number}`,
  };
}

function edgeCollector() {
  const edges = [];
  return {
    edges,
    add(from, to) {
      edges.push({ id: `e-${padded(edges.length + 1)}`, from: `q-${padded(from + 1)}`, to: `q-${padded(to + 1)}` });
    },
  };
}

function materialize(positions) {
  return positions.map(([x, y], index) => ({ ...contentFor(index), x, y }));
}

function chainPositions(n) {
  const positions = new Array(n);
  // Short chains read as one row; long chains fold into a compact snake.
  const cols = n <= 40 ? n : Math.max(2, Math.ceil(Math.sqrt(n)));
  for (let index = 0; index < n; index += 1) {
    const row = Math.floor(index / cols);
    const offset = index % cols;
    const col = row % 2 === 0 ? offset : cols - 1 - offset;
    positions[index] = [col * COL_W, row * ROW_H];
  }
  return positions;
}

function chainEdges(n) {
  const out = edgeCollector();
  for (let index = 1; index < n; index += 1) out.add(index - 1, index);
  return out.edges;
}

function treePositions(n) {
  const positions = new Array(n);
  const cols = Math.max(1, Math.ceil(Math.sqrt(n * 1.6)));
  let levelStart = 0;
  let levelCount = 1;
  let row = 0;
  while (levelStart < n) {
    const count = Math.min(levelCount, n - levelStart);
    for (let offset = 0; offset < count; offset += cols) {
      const rowWidth = Math.min(cols, count - offset);
      const center = (rowWidth - 1) / 2;
      for (let col = 0; col < rowWidth; col += 1) {
        positions[levelStart + offset + col] = [(col - center) * COL_W, row * ROW_H];
      }
      row += 1;
    }
    levelStart += levelCount;
    levelCount *= 2;
  }
  return positions;
}

function treeEdges(n) {
  const out = edgeCollector();
  // Binary heap topology in breadth-first order; levels wrap into bands.
  for (let index = 1; index < n; index += 1) out.add(Math.floor((index - 1) / 2), index);
  return out.edges;
}

function hubPositions(n) {
  const positions = new Array(n);
  positions[0] = [0, 0];
  let index = 1;
  for (let ring = 1; index < n; ring += 1) {
    for (let col = -ring; col <= ring && index < n; col += 1) {
      positions[index] = [col * COL_W, -ring * ROW_H];
      index += 1;
    }
    for (let row = -ring + 1; row <= ring && index < n; row += 1) {
      positions[index] = [ring * COL_W, row * ROW_H];
      index += 1;
    }
    for (let col = ring - 1; col >= -ring && index < n; col -= 1) {
      positions[index] = [col * COL_W, ring * ROW_H];
      index += 1;
    }
    for (let row = ring - 1; row > -ring && index < n; row -= 1) {
      positions[index] = [-ring * COL_W, row * ROW_H];
      index += 1;
    }
  }
  return positions;
}

function hubEdges(n) {
  const out = edgeCollector();
  for (let index = 1; index < n; index += 1) out.add(0, index);
  return out.edges;
}

function meshPositions(n) {
  const positions = new Array(n);
  let cols = Math.max(1, Math.ceil(Math.sqrt(n)));
  if (cols % 2 === 0) cols += 1; // odd width keeps a node at (0, 0)
  const center = (cols - 1) / 2;
  for (let index = 0; index < n; index += 1) {
    const row = Math.floor(index / cols);
    const col = index % cols;
    positions[index] = [(col - center) * COL_W, row * ROW_H];
  }
  return positions;
}

function meshEdges(n) {
  const out = edgeCollector();
  let cols = Math.max(1, Math.ceil(Math.sqrt(n)));
  if (cols % 2 === 0) cols += 1;
  for (let index = 0; index < n; index += 1) {
    const row = Math.floor(index / cols);
    const col = index % cols;
    if (col > 0) out.add(index - 1, index);
    if (row > 0) out.add(index - cols, index);
  }
  return out.edges;
}

/**
 * Build a deterministic synthetic Chinese academic-question graph for one of
 * four shapes. n must be a positive integer. Distinct nodes occupy cells on a
 * 240 x 120 grid, so every pair has |dx| >= 190 or |dy| >= 85.
 */
export function sample(n, shape = 'tree') {
  if (!Number.isInteger(n) || n < 1) throw new RangeError('n must be a positive integer');
  if (!SHAPES.includes(shape)) throw new RangeError(`shape must be one of: ${SHAPES.join(', ')}`);

  let positions;
  let edges;
  if (shape === 'tree') {
    positions = treePositions(n);
    edges = treeEdges(n);
  } else if (shape === 'chain') {
    positions = chainPositions(n);
    edges = chainEdges(n);
  } else if (shape === 'hub') {
    positions = hubPositions(n);
    edges = hubEdges(n);
  } else {
    positions = meshPositions(n);
    edges = meshEdges(n);
  }
  return { nodes: materialize(positions), edges };
}
