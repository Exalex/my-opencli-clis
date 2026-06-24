import { cli, Strategy } from '@jackwener/opencli/registry';

const PLANS = {
  coding: 'https://console.volcengine.com/ark/region:cn-beijing/subscription/coding-plan',
  agent:  'https://console.volcengine.com/ark/region:cn-beijing/subscription/agent-plan',
};

cli({
  site: 'ark',
  name: 'usage',
  access: 'read',
  description: '火山方舟 Agent/Coding Plan 套餐用量（当前会话 / 近 1 周 / 近 1 月）',
  domain: 'console.volcengine.com',
  strategy: Strategy.COOKIE,
  browser: true,
  args: [
    { name: 'plan', type: 'string', default: 'coding', help: '套餐类型：coding | agent' },
  ],
  columns: ['window', 'percent', 'refresh_in', 'plan', 'plan_type', 'start_at', 'end_at', 'days_left'],
  func: async (page, kwargs) => {
    const plan = String(kwargs.plan || 'coding').toLowerCase();
    const url  = PLANS[plan];
    if (!url) throw new Error(`plan 只能是 coding 或 agent，收到：${plan}`);

    await page.goto(url);
    // 数据是微前端异步渲染的，给它几秒
    await page.wait(4);

    const data = await page.evaluate(`
      (async () => {
        // 等到正文出现“套餐用量限额” + 至少一个百分比
        const deadline = Date.now() + 8000;
        const ready = () => {
          const t = document.body.innerText || '';
          return t.includes('套餐用量限额') && /\\d+\\s*%/.test(t);
        };
        while (!ready() && Date.now() < deadline) {
          await new Promise(r => setTimeout(r, 400));
        }

        const txt = document.body.innerText || '';

        // —— 套餐基础信息 ——
        const pick = (label) => {
          const re = new RegExp(label + '\\\\s*\\\\n([^\\\\n]+)');
          const m = txt.match(re);
          return m ? m[1].trim() : '';
        };
        const planType = pick('套餐类型');
        const status   = pick('订阅状态');
        const startAt  = pick('开始时间');
        const endAt    = pick('结束时间');
        const daysLeft = pick('剩余时间');

        // —— 三个窗口的用量 ——
        // 文本结构形如：
        //   当前会话 \\n 当前时段暂无调用 \\n 0 \\n %
        //   近 1 周  \\n 4天12时34分钟后刷新 \\n 27 \\n %
        //   近 1 月  \\n 23天12时34分钟后刷新 \\n 62 \\n %
        const windows = [];
        const winRe = /(当前会话|近\\s*1\\s*周|近\\s*1\\s*月)\\s*\\n([^\\n]+)\\n\\s*(\\d+)\\s*\\n\\s*%/g;
        let m;
        while ((m = winRe.exec(txt)) !== null) {
          windows.push({
            window: m[1].replace(/\\s+/g, ''),
            refresh_in: m[2].trim(),
            percent: Number(m[3]),
          });
        }

        return {
          plan_type: planType,
          status,
          start_at: startAt,
          end_at: endAt,
          days_left: daysLeft,
          windows,
          ready: ready(),
          raw_len: txt.length,
        };
      })()
    `);

    if (!data?.windows?.length) {
      throw new Error('未抓到用量数据（页面还没渲染完，或登录态过期）。先在 Chrome 里手动访问一次该页面试试。');
    }

    return data.windows.map((w) => ({
      window: w.window,
      percent: w.percent,
      refresh_in: w.refresh_in,
      plan,
      plan_type: data.plan_type,
      start_at: data.start_at,
      end_at: data.end_at,
      days_left: data.days_left,
    }));
  },
});
