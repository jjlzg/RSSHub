import { load } from 'cheerio';
import type { DataItem, Route } from '@/types';
import cache from '@/utils/cache';
import ofetch from '@/utils/ofetch';
import { parseDate } from '@/utils/time';

export const route: Route = {
    path: '/dlw',
    categories: ['news'],
    example: '/bjx/dlw',
    parameters: {},
    features: {
        requireConfig: false,
        requirePuppeteer: false,
        antiCrawler: false,
        supportBT: false,
        supportPodcast: false,
        supportScihub: false,
    },
    name: '中国电力网 - 综合新闻首页',
    maintainers: ['yourname'],
    description: 'http://www.chinapower.com.cn/fd/ 首页新闻列表，抓取 cp-article 正文',
    handler: async () => {
        const host = 'http://www.chinapower.com.cn/fd/';
        const html = await ofetch(host, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            },
            timeout: 8000,
        });
        const $ = load(html);
        const listEl = $('.cp-main .list .item').get();

        const items: DataItem[] = [];
        for (const el of listEl) {
            try {
                const $item = load(el);
                const linkEl = $item('h2 a');
                const title = linkEl.attr('title')?.trim() || linkEl.text().trim();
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
                    // 详情页精准选择器
                    const pubText = $detail('.info').text().match(/发布时间：\s*(\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2})/)?.[1];
                    const pubDate = parseDate(pubText);
                    const content = $detail('.content').html() || '';

                    return {
                        title,
                        link: itemUrl,
                        guid: itemUrl,
                        description: content,
                        pubDate,
                    } as DataItem;
                });
                items.push(single);
            } catch {
                continue;
            }
        }

        return {
            title: '中国电力网 综合新闻',
            link: host,
            item: items,
        };
    },
};
