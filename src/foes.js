// 影子。cost 是出兵时占的预算，from 是第几晚开始出现，out 是溜进核心灭几盏灯。
// dodge 是会绕路：前面有人堵着，旁边又走得通，就换条路走；没得绕才停下来打。别的影子撞上谁打谁。
export const FOES = {
  shade: { name: '影', hp: 520, atk: 105, def: 4, res: 0, gap: 1.4, speed: 0.72, cost: 10, from: 1, out: 1, load: 1, say: '普通的影子' },
  swift: { name: '疾影', hp: 300, atk: 72, def: 0, res: 0, gap: 1.1, speed: 1.45, cost: 11, from: 1, out: 1, load: 1, dodge: true, say: '跑得快，血薄，前面有人堵着就绕路' },
  swarm: { name: '碎影', hp: 165, atk: 48, def: 0, res: 0, gap: 1, speed: 0.95, cost: 4, from: 2, out: 1, load: 1, say: '一来一大把' },
  husk: { name: '壳影', hp: 980, atk: 165, def: 46, res: 0, gap: 1.8, speed: 0.55, cost: 22, from: 3, out: 1, load: 2, say: '壳很硬，实弹打不动' },
  spit: { name: '蚀影', hp: 560, atk: 128, def: 4, res: 45, gap: 2.1, range: 2, speed: 0.6, cost: 20, from: 4, out: 1, load: 1, say: '隔着两格就能打人，脉冲对它没什么用' },
  veil: { name: '隐影', hp: 470, atk: 118, def: 6, res: 10, gap: 1.3, speed: 0.85, cost: 17, from: 5, out: 1, load: 1, veiled: true, dodge: true, say: '看不见，也会绕路，被拦住或者被干扰才现形' },
  drift: { name: '浮影', hp: 520, atk: 0, def: 0, res: 20, gap: 9, speed: 0.62, cost: 18, from: 6, out: 1, load: 0, floats: true, say: '拦不住，只能打下来' },
  maw: { name: '噬灯', hp: 9800, atk: 420, def: 22, res: 22, gap: 2.4, speed: 0.34, cost: 0, from: 5, out: 4, load: 3, boss: true, say: '大块头，溜进来一次灭四盏' },
};
