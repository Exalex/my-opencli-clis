import { cli, Strategy } from '@jackwener/opencli/registry';

cli({
  site: 'wscn',
  name: 'morning',
  access: 'read',
  description: '华尔街见闻最新早报（早餐 FM-Radio + 会员早报）',
  domain: 'wallstreetcn.com',
  strategy: Strategy.COOKIE,
  browser: true,
  args: [
    { name: 'limit', type: 'int', default: 5, help: '返回条数（按时间倒序）' },
    { name: 'kind', type: 'string', default: 'all', help: '过滤类型：all | fm | member' },
  ],
  columns: ['rank', 'date', 'kind', 'title', 'url'],
  pipeline: [
    { navigate: 'https://wallstreetcn.com/news/breakfast' },
    { evaluate: `(async () => {
        const r = await fetch('https://api-one-wscn.awtmt.com/apiv1/content/information-flow?channel=breakfast&accept=article&cursor=&limit=30&action=upglide', { credentials: 'include' });
        const j = await r.json();
        return (j?.data?.items || [])
          .map(it => it.resource)
          .filter(r => r && r.id && r.title)
          .map(r => {
            const isMember = (r.uri || '').includes('/member/');
            const isFm = /早餐\\s*FM/i.test(r.title);
            const kind = isMember ? 'member' : (isFm ? 'fm' : 'other');
            const d = new Date((r.display_time || 0) * 1000);
            const pad = n => String(n).padStart(2, '0');
            const date = isNaN(d.getTime()) ? '' : (d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()));
            return { id: r.id, title: r.title, url: r.uri, time: r.display_time, date, kind };
          });
      })()` },
    { filter: "args.kind === 'all' || item.kind === args.kind" },
    { sort: { by: 'time', order: 'desc' } },
    { map: {
        rank:  '${{ index + 1 }}',
        date:  '${{ item.date }}',
        kind:  '${{ item.kind }}',
        title: '${{ item.title }}',
        url:   '${{ item.url }}',
    } },
    { limit: '${{ args.limit }}' },
  ],
});
