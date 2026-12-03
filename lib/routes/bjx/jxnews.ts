import { load } from 'cheerio';
import type { DataItem, Route } from '@/types';
import cache from '@/utils/cache';
import ofetch from '@/utils/ofetch';
import { parseDate } from '@/utils/time';

export const route: Route = {
    path: '/jxnews/top/:limit?',
    categories: ['traditional-media'],
    example: '/bjx/jxnews/top',
    parameters: {
        limit: {
            description: '传 25 切换为江西新闻，其他为九江新闻',
            type: 'string',
        },
    },
    features: {
        requireConfig: false,
        requirePuppeteer: false,
        antiCrawler: false,
        supportBT: false,
        supportPodcast: false,
        supportScihub: false,
    },
    name: '江西新闻 / 九江新闻 头条',
    maintainers: ['yourname'],
    description: '原老路由迁移，使用标准 URL API，消除 url.resolve 弃用警告',
    handler: async (ctx) => {
        const limit = ctx.req.param('limit');

        let host: string;
        let citytitle: string;

        if (limit === '25') {
            host = 'https://tt.m.jxnews.com.cn/JXNews';
            citytitle = '江西新闻';
        } else {
            host = 'http://tt.m.jxnews.com.cn/jjtop';
            citytitle = '九江新闻';
        }

        const html = await ofetch(host, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
            },
            timeout: 8000
        });
        const $ = load(html);
        // 按你给的源码：ul.list-specials 下 li 新闻条目
        const listEl = $('ul.list-specials > li').get();

        const items: DataItem[] = [];
        for (const el of listEl) {
            const $item = load(el);
            const a = $item('a');
            const title = $item('.list-text-style').text().trim();
            const href = a.attr('href') || '';
            // 标准 WHATWG URL，替代旧 url.resolve，消除警告
            const itemUrl = new URL(href, host).href;

            const single = await cache.tryGet(itemUrl, async () => {
                const resHtml = await ofetch(itemUrl, {
                    headers: {
                        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
                    },
                    timeout: 8000
                });
                const $detail = load(resHtml);
                const contents = $detail('.news-content').html() || '';
                // 优先页面自带时间文本
                const timeText = $detail('div.col-xs-8').text().trim().substring(0, 19);

                return {
                    title,
                    link: itemUrl,
                    guid: itemUrl,
                    description: contents || '【正文获取失败】',
                    pubDate: timeText ? parseDate(timeText) : undefined,
                } as DataItem;
            });
            items.push(single);
        }

        return {
            title: citytitle,
            link: host,
            item: items,
        };
    },
};
