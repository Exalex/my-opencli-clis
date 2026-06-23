import { cli, Strategy } from '@jackwener/opencli/registry';

function parseArticleId(input) {
  if (!input) return '';
  const s = String(input).trim();
  if (/^\d+$/.test(s)) return s;
  const m = s.match(/\/articles\/(\d+)/);
  return m ? m[1] : '';
}

cli({
  site: 'wscn',
  name: 'read',
  access: 'read',
  description: '读华尔街见闻文章正文（标题/作者/时间/正文）',
  domain: 'wallstreetcn.com',
  strategy: Strategy.COOKIE,
  browser: true,
  args: [
    { name: 'id', required: true, help: '文章 id 或完整 URL（含 /articles/<id>）' },
    { name: 'format-out', default: 'md', help: '输出格式：md | html | json' },
  ],
  columns: ['title', 'author', 'time', 'url'],
  func: async (page, kwargs) => {
    const id = parseArticleId(kwargs.id);
    if (!id) {
      throw new Error('无法识别文章 id，请传 https://wallstreetcn.com/articles/<id> 或裸 id');
    }
    const articleUrl = `https://wallstreetcn.com/articles/${id}`;
    await page.goto(articleUrl);
    await page.wait(1);

    const data = await page.evaluate(`
      (async () => {
        const r = await fetch('https://api-one-wscn.awtmt.com/apiv1/content/articles/${id}?extract=0', { credentials: 'include' });
        const j = await r.json();
        const d = j?.data || {};
        return {
          id: d.id,
          title: d.title || '',
          author: d.author?.display_name || '',
          time: d.display_time || 0,
          uri: d.uri || '',
          audio: d.audio_uri || '',
          image: d.image?.uri || '',
          content_short: d.content_short || '',
          content: d.content || '',
        };
      })()
    `);

    if (!data?.title) {
      throw new Error(`未取到文章 ${id}，可能需要登录或文章不存在`);
    }

    const pad = (n) => String(n).padStart(2, '0');
    const d = new Date((data.time || 0) * 1000);
    const timeStr = isNaN(d.getTime())
      ? ''
      : `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;

    const fmt = (kwargs['format-out'] || 'md').toLowerCase();
    if (fmt === 'json') {
      console.log(JSON.stringify(data, null, 2));
    } else if (fmt === 'html') {
      console.log(`<h1>${data.title}</h1>`);
      console.log(`<p><em>${data.author} · ${timeStr}</em></p>`);
      console.log(data.content);
    } else {
      // markdown: 简单 HTML → MD（标题用 ## 起头，<p> → 空行，<img> → ![]()）
      let md = data.content || '';
      md = md.replace(/<h2[^>]*>([\s\S]*?)<\/h2>/gi, '\n## $1\n');
      md = md.replace(/<h3[^>]*>([\s\S]*?)<\/h3>/gi, '\n### $1\n');
      md = md.replace(/<strong[^>]*>([\s\S]*?)<\/strong>/gi, '**$1**');
      md = md.replace(/<em[^>]*>([\s\S]*?)<\/em>/gi, '*$1*');
      md = md.replace(/<img[^>]*?src=["']([^"']+)["'][^>]*>/gi, '\n![]($1)\n');
      md = md.replace(/<a[^>]*?href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, '[$2]($1)');
      md = md.replace(/<br\s*\/?\s*>/gi, '\n');
      md = md.replace(/<\/p>/gi, '\n\n');
      md = md.replace(/<[^>]+>/g, '');
      md = md.replace(/\n{3,}/g, '\n\n').trim();

      console.log(`# ${data.title}`);
      console.log('');
      console.log(`> ${data.author} · ${timeStr} · [原文](${articleUrl})`);
      if (data.image) {
        console.log('');
        console.log(`![cover](${data.image})`);
      }
      if (data.audio) {
        console.log('');
        console.log(`🎧 音频：${data.audio}`);
      }
      console.log('');
      console.log(md);
    }

    return [{
      title: data.title,
      author: data.author,
      time: timeStr,
      url: articleUrl,
    }];
  },
});
