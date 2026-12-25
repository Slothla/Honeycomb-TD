// 兵种表。想调强弱只改这里的数字；想加兵种就照着抄一条。
//
// place   站哪：road 站路上（能挡人），deck 站高台
// hp 生命  atk 攻击  def 装甲（减实弹）  res 抗扰（减脉冲，百分比）
// gap 几秒打一下  range 射程几格  block 能同时挡几个  dmg solid 实弹 / pulse 脉冲
// skill   need 充满要几秒  last 持续几秒（0 是一下子放完）
// prop    立绘里该有的东西，画图的人看这一列
export const ROLES = {
  guard: { name: '拦截', dept: '防线', job: '站在路上把影子拦住' },
  fire: { name: '火力', dept: '外勤', job: '站高台输出' },
  field: { name: '牵制', dept: '研究', job: '让影子变慢、变脆、现形' },
  mend: { name: '恢复', dept: '医疗', job: '给机体补血、套护盾' },
  power: { name: '充能', dept: '动力', job: '让别人的技能来得更快' },
};

export const CLASSES = [
  { id: 'shield', role: 'guard', name: '盾卫', place: 'road', hp: 1900, atk: 70, def: 34, res: 10, gap: 1.3, range: 1, block: 3, dmg: 'solid',
    skill: { id: 'close', name: '合拢', need: 20, last: 9, say: '受到的伤害减少六成，多挡一个' },
    say: '最能扛，一个人堵一条路', good: '成群的小影子', bad: '脉冲伤害', prop: '半人高的折叠盾，装甲最厚，站姿重心低' },
  { id: 'sweep', role: 'guard', name: '横扫', place: 'road', hp: 1450, atk: 118, def: 22, res: 5, gap: 1.35, range: 1, block: 2, dmg: 'solid',
    skill: { id: 'arc', name: '半圆', need: 17, last: 7, say: '攻击打到周围一格的所有影子，伤害提高四成' },
    say: '边挡边清，打的是挡住的全部目标', good: '挤成一团的影子', bad: '单个大块头', prop: '比人高的长柄刃，腰和肩要留出挥动的空间' },
  { id: 'hook', role: 'guard', name: '收线', place: 'road', hp: 1280, atk: 96, def: 18, res: 10, gap: 1.15, range: 2, block: 1, dmg: 'solid',
    skill: { id: 'reel', name: '拖回', need: 14, last: 0, say: '把射程里走得最靠前的影子拽回来，并定住两秒' },
    say: '把漏过去的拽回来', good: '跑得快的影子', bad: '同时来一群', prop: '前臂绕着缆绳和抓钩，手套厚，靴底有钉' },

  { id: 'rapid', role: 'fire', name: '连射', place: 'deck', hp: 760, atk: 47, def: 6, res: 0, gap: 0.5, range: 3, block: 0, dmg: 'solid',
    skill: { id: 'burst', name: '压制', need: 18, last: 7, say: '攻速翻一倍多' },
    say: '稳定输出，先打走得最靠前的', good: '没有装甲的影子', bad: '壳影', prop: '短枪，弹鼓挂在腰侧，袖子挽起来' },
  { id: 'long', role: 'fire', name: '长狙', place: 'deck', hp: 640, atk: 265, def: 4, res: 0, gap: 2.6, range: 5, block: 0, dmg: 'solid', aim: 'big',
    skill: { id: 'mark', name: '定点', need: 24, last: 0, say: '下一枪打四倍伤害，无视装甲' },
    say: '先挑血最厚的打', good: '大块头和壳影', bad: '成群的小影子', prop: '比人高的长枪，单眼瞄具，外套下摆长' },
  { id: 'burst', role: 'fire', name: '爆破', place: 'deck', hp: 700, atk: 118, def: 6, res: 0, gap: 2.5, range: 3, block: 0, dmg: 'solid', splash: 1, aim: 'crowd',
    skill: { id: 'salvo', name: '齐射', need: 22, last: 0, say: '往最挤的地方连打三发' },
    say: '打一片', good: '被拦住的一群', bad: '跑得快、散着走的', prop: '肩扛发射筒，护目镜，背后插着备用弹' },
  { id: 'prism', role: 'fire', name: '折光', place: 'deck', hp: 680, atk: 92, def: 4, res: 15, gap: 1.6, range: 3, block: 0, dmg: 'pulse', chain: 2,
    skill: { id: 'split', name: '散射', need: 20, last: 8, say: '每次多折两个目标，伤害不衰减' },
    say: '脉冲伤害，会在影子之间弹', good: '壳影', bad: '抗扰高的蚀影', prop: '手腕和指尖嵌着棱镜片，不拿枪' },

  { id: 'field', role: 'field', name: '力场', place: 'deck', hp: 720, atk: 40, def: 8, res: 20, gap: 1.5, range: 2, block: 0, dmg: 'pulse', slow: 0.35, all: true,
    skill: { id: 'freeze', name: '凝滞', need: 24, last: 2.6, say: '射程里的影子全部停住' },
    say: '让一整片走不动', good: '跑得快的影子', bad: '射程短，要站在弯角', prop: '背后浮着三片环形发射器，手里只有一块平板' },
  { id: 'jam', role: 'field', name: '干扰', place: 'deck', hp: 700, atk: 58, def: 6, res: 25, gap: 1.4, range: 3, block: 0, dmg: 'pulse', shred: 0.4, reveal: true,
    skill: { id: 'deaf', name: '失聪', need: 23, last: 7, say: '射程里的影子不能攻击，受到的伤害提高三成' },
    say: '拆装甲，让隐影现形', good: '壳影、隐影', bad: '自己打不死人', prop: '大耳罩，肩上停着两只小无人机' },
  { id: 'net', role: 'field', name: '布网', place: 'deck', hp: 700, atk: 74, def: 6, res: 10, gap: 1.8, range: 3, block: 0, dmg: 'pulse', root: 0.8,
    skill: { id: 'trap', name: '落网', need: 21, last: 0, say: '在路上铺三张网，踩上去定住三秒' },
    say: '一次定住一个', good: '单个精英', bad: '成群的小影子', prop: '腰后挂着一圈线轴，手指间拉着发亮的细线' },

  { id: 'repair', role: 'mend', name: '修补', place: 'deck', hp: 740, atk: 0, heal: 150, def: 6, res: 10, gap: 1.7, range: 3, block: 0, dmg: 'heal',
    skill: { id: 'rush', name: '抢修', need: 21, last: 7, say: '同时修射程里的所有人' },
    say: '谁血少先修谁', good: '拦截位顶得住的时候', bad: '一下子打光血的', prop: '工具箱背在身前，袖口一排细工具，身边跟着修理机' },
  { id: 'dome', role: 'mend', name: '护持', place: 'deck', hp: 800, atk: 0, heal: 78, def: 10, res: 20, gap: 1.8, range: 2, block: 0, dmg: 'heal', shield: 190,
    skill: { id: 'cover', name: '穹顶', need: 23, last: 0, say: '给射程里的人各套一层厚护盾' },
    say: '平时小修，攒好了套盾', good: '大块头的重击', bad: '拖得很久的消耗', prop: '宽袖长外套，掌心托着半球形的光' },

  { id: 'cell', role: 'power', name: '电容', place: 'deck', hp: 760, atk: 52, def: 8, res: 10, gap: 1.5, range: 2, block: 0, dmg: 'pulse', feed: 0.55,
    skill: { id: 'dump', name: '放电', need: 22, last: 0, say: '射程里的人立刻多充八秒' },
    say: '旁边的人技能来得更快', good: '技能强的队伍', bad: '身边没人', prop: '背着柱状电容，粗线缆从领口接到手套' },
  { id: 'beacon', role: 'power', name: '信标', place: 'deck', hp: 760, atk: 56, def: 8, res: 10, gap: 1.5, range: 2, block: 0, dmg: 'pulse', cheer: 0.2,
    skill: { id: 'tune', name: '校准', need: 22, last: 9, say: '射程里的人射程加一，攻击再提高三成' },
    say: '旁边的人打得更疼', good: '火力扎堆', bad: '分散站位', prop: '手持折叠天线，披肩上缝着反光条' },
];

export const classOf = id => CLASSES.find(c => c.id === id) ?? CLASSES[0];
export const classesIn = role => CLASSES.filter(c => c.role === role);
