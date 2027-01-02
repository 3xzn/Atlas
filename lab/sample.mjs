const topics = [
  '知识与确信',
  '理由与原因',
  '认识的界限',
  '经验的作用',
  '证据与判断',
  '直觉与推理',
  '语言与意义',
  '问题的历史',
  '怀疑的限度',
  '事实与价值',
  '记忆与自我',
  '时间与意识',
  '实践与行动',
  '理性与信念',
  '他人的经验',
  '反例的作用',
  '解释与预测',
  '理解与认可',
]
export function sample(n, shape = 'tree') {
  const nodes = [],
    edges = [],
    w = n === 18 ? 5 : Math.ceil(Math.sqrt(n))
  function edge(from, to) {
    edges.push({ id: 'e' + from + '-' + to, from: 'q' + from, to: 'q' + to, source: 'lab' })
  }
  for (let i = 0; i < n; i++) {
    const subject = topics[i % topics.length]
    nodes.push({
      id: 'q' + i,
      title: subject + (i < 18 ? '' : ' · ' + i + ' 的适用范围与例外'),
      source: '合成资料 / ' + shape + ' / Q' + i + ' · 修订 1',
      body:
        '关于「' +
        subject +
        '」，我们依据什么作出判断？\n\n如果换一个观察者，同一份材料是否足以支持原有的结论？\n\n可以先区分理解一项主张与认可它，再记录仍需核对的依据。',
      x: (i % w) * 225,
      y: Math.floor(i / w) * 112,
    })
    if (i) {
      edge(shape === 'hub' ? 0 : shape === 'tree' ? (i % w ? i - 1 : i - w) : i - 1, i)
      if (shape === 'mesh' && i >= w) edge(i - w, i)
    }
  }
  return { nodes, edges }
}
