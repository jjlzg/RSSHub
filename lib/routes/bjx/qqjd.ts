import { load } from 'cheerio';
import type { DataItem, Route } from '@/types';
import cache from '@/utils/cache';
import ofetch from '@/utils/ofetch';
import { parseDate } from '@/utils/time';

export const route: Route = {
    path: '/qqjd',
    categories: ['software'],
    example: '/bjx/qqjd',
    parameters: {},
    features: {
        requireConfig: false,
        requirePuppeteer: false,
        antiCrawler: false,
        supportBT: false,
        supportPodcast: false,
        supportScihub: false,
    },
    name: 'myqqjd - 安卓应用',
    maintainers: ['yourname'],
    description: 'https://myqqjd.com/android 安卓应用分类页面',
    handler: async () => {
        const host = 'https://myqqjd.com/android';
        const html = await ofetch(host, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            },
            timeout: 8000,
        });
        const $ = load(html);
        const listEl = $('article.post').get();

        const items: DataItem[] = [];
        for (const el of listEl) {
            try {
                const $item = load(el);
                const linkEl = $item('h2.entry-title a');
                const title = linkEl.text().trim() || '';
                const href = linkEl.attr('href') || '';
                const itemUrl = new URL(href, host).href;

                // 列表直接拿到 time datetime，不用再去详情页抓时间
                const timeAttr = $item('time').attr('datetime') || '';
                const pubDate = parseDate(timeAttr);

                const single = await cache.tryGet(itemUrl, async () => {
                    const detailHtml = await ofetch(itemUrl, {
                        headers: {
                            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                        },
                        timeout: 8000,
                    });
                    const $detail = load(detailHtml);
                    // 你后续拿到详情页后可以改成实际正文容器，先用通用兜底
                    const content = $detail('.entry-content').html() || $detail('article').html() || '';

                    return {
                        title,
                        link: itemUrl,
                        guid: itemUrl,
                        description: content || '【正文抓取失败】',
                        pubDate,
                    } as DataItem;
                });
                items.push(single);
            } catch {
                continue;
            }
        }

        return {
            title: '千千经典安卓应用',
            link: host,
            item: items,
        };
    },
};
