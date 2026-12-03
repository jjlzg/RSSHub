import { load } from 'cheerio';
import type { DataItem, Route } from '@/types';
import cache from '@/utils/cache';
import ofetch from '@/utils/ofetch';
import { parseDate } from '@/utils/time';

export const route: Route = {
    path: '/423down',
    categories: ['software'],
    example: '/bjx/423down',
    parameters: {},
    features: {
        requireConfig: false,
        requirePuppeteer: false,
        antiCrawler: false,
        supportBT: false,
        supportPodcast: false,
        supportScihub: false,
    },
    name: '423Down - Android APK',
    maintainers: ['yourname'],
    description: 'https://www.423down.com/apk 安卓软件分类',
    handler: async () => {
        const host = 'https://www.423down.com/apk';
        const html = await ofetch(host, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            },
            timeout: 8000,
        });
        const $ = load(html);
        const listEl = $('ul.excerpt > li').get();

        const items: DataItem[] = [];
        for (const el of listEl) {
            try {
                const $item = load(el);
                const linkEl = $item('h2 a');
                const title = linkEl.text().trim() || '';
                const href = linkEl.attr('href') || '';
                const itemUrl = new URL(href, host).href;

                const single = await cache.tryGet(itemUrl, async () => {
                    const detailHtml = await ofetch(itemUrl, {
                        headers: {
                            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                        },
                        timeout: 8000,
                    });
                    const $detail = load(detailHtml);

                    // 发布时间：meta-info 里开头日期
                    const metaText = $detail('.meta-info').text().trim();
                    const dateMatch = metaText.match(/\d{4}-\d{2}-\d{2}/);
                    const pubDateStr = dateMatch ? dateMatch[0] : '';
                    const pubDate = parseDate(pubDateStr);

                    // 正文：.entry
                    const content = $detail('.entry').html() || '';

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
            title: '423Down安卓',
            link: host,
            item: items,
        };
    },
};
