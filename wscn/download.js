import { cli, Strategy } from '@jackwener/opencli/registry';
import { downloadArticle } from '@jackwener/opencli/download/article-download';

function parseArticleId(input) {
  if (!input) return '';
  const s = String(input).trim();
  if (/^\d+$/.test(s)) return s;
  const m = s.match(/\/articles\/(\d+)/);
  return m ? m[1] : '';
}

cli({
  site: 'wscn',
  name: 'download',
  access: 'read',
  description: '把华尔街见闻文章（标题/时间/正文/图片/音频）打包导出为 Markdown',
  domain: 'wallstreetcn.com',
  strategy: Strategy.COOKIE,
  browser: true,
  args: [
    { name: 'id', required: true, help: '文章 id 或 https://wallstreetcn.com/articles/<id>' },
    { name: 'output', default: './wscn-articles', help: '输出目录' },
    { name: 'download-images', type: 'boolean', default: true, help: '是否把图片下载到本地（默认开）' },
    { name: 'download-audio',  type: 'boolean', default: false, help: '是否把 FM 音频下载到本地' },
  ],
  columns: ['title', 'author', 'publish_time', 'status', 'size'],
  func: async (page, kwargs) => {
    const id = parseArticleId(kwargs.id);
    if (!id) throw new Error('无法识别文章 id');
    const articleUrl = `https://wallstreetcn.com/articles/${id}`;

    await page.goto(articleUrl);
    await page.wait(1);

    const meta = await page.evaluate(`
      (async () => {
        const r = await fetch('https://api-one-wscn.awtmt.com/apiv1/content/articles/${id}?extract=0', { credentials: 'include' });
        const j = await r.json();
        const d = j?.data || {};
        // 收集所有图片
        const imgs = [];
        if (d.image?.uri) imgs.push(d.image.uri);
        const html = d.content || '';
        const re = /<img[^>]*?src=["']([^"']+)["'][^>]*>/gi;
        let m;
        while ((m = re.exec(html)) !== null) {
          if (!/^data:/i.test(m[1])) imgs.push(m[1]);
        }
        return {
          id: d.id,
          title: d.title || '',
          author: d.author?.display_name || '',
          time: d.display_time || 0,
          uri: d.uri || '',
          audio: d.audio_uri || '',
          image: d.image?.uri || '',
          contentHtml: html,
          imageUrls: [...new Set(imgs)],
        };
      })()
    `);

    if (!meta?.title) {
      throw new Error(`未取到文章 ${id}，可能需要登录或文章不存在`);
    }

    const pad = (n) => String(n).padStart(2, '0');
    const d = new Date((meta.time || 0) * 1000);
    const publishTime = isNaN(d.getTime())
      ? ''
      : `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;

    // 在正文 HTML 前面拼一行 cover/audio 作为附加块，方便 article-download 一起处理
    let html = meta.contentHtml || '';
    if (meta.image) {
      html = `<p><img src="${meta.image}" alt="cover"/></p>\n` + html;
    }
    if (meta.audio) {
      html += `\n<p>🎧 <a href="${meta.audio}">${meta.audio}</a></p>`;
    }

    const result = await downloadArticle({
      title: meta.title,
      author: meta.author,
      publishTime,
      sourceUrl: articleUrl,
      contentHtml: html,
      imageUrls: meta.imageUrls,
    }, {
      output: kwargs.output,
      downloadImages: kwargs['download-images'],
      imageHeaders: { Referer: 'https://wallstreetcn.com/' },
    });

    // 可选：把音频也单独下到 audio.mp3
    if (kwargs['download-audio'] && meta.audio) {
      try {
        const path = await import('node:path');
        const fs = await import('node:fs');
        const dir = result?.outputPath ? path.dirname(result.outputPath) : kwargs.output;
        const audioPath = path.join(dir, 'audio.mp3');
        const buf = Buffer.from(await (await fetch(meta.audio)).arrayBuffer());
        fs.writeFileSync(audioPath, buf);
        result.audioPath = audioPath;
      } catch (e) {
        result.audioError = String(e?.message || e);
      }
    }

    return [{
      title: meta.title,
      author: meta.author,
      publish_time: publishTime,
      status: result?.success === false ? 'failed' : 'ok',
      size: result?.size ?? result?.contentSize ?? '',
      output_path: result?.outputPath ?? '',
    }];
  },
});
