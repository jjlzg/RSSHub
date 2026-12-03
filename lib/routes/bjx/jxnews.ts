import { load } from 'cheerio';
import type { DataItem, Route } from '@/types';
import ofetch from '@/utils/ofetch';

export const route: Route = {
    path: '/jxnews/top/:limit?',
    categories: ['traditional-media'],
    example: '/bjx/jxnews/top',
    parameters: {},
    features: {
        requireConfig: false,
        requirePuppeteer: false,
        antiCrawler: false,
        supportBT: false,
        supportPodcast: false,
        supportScihub: false,
    },
    name: '江西新闻 / 九江新闻 头条（仅列表）',
    maintainers: ['yourname'],
    description: '仅抓取列表标题与链接，不请求详情页，减少超时',
    handler: async (ctx) => {
        const limit = ctx.req.param('limit');
        let host: string;
        let citytitle: string;

        if (limit === '25') {
            host = 'https://tt.m.jxnews.com.cn/JXNews';
            citytitle = '江西新闻';
        } else {
            host = 'https://tt.m.jxnews.com.cn/jjtop';
            citytitle = '九江新闻';
        }

        try {
            const html = await ofetch(host, {
                headers: {
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                    Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
                    'Accept-Language': 'zh-CN,zh;q=0.9',
                    Referer: host,
                },
                timeout: 8000,
            });
            const $ = load(html);
            const listEl = $('ul.list-specials > li').get();

            const items: DataItem[] = [];
            for (const el of listEl) {
                const $item = load(el);
                const a = $item('a');
                const title = $item('.list-text-style').text().trim() || a.attr('title')?.trim();
                const href = a.attr('href') || '';
                if (!title || !href) continue;

                const itemUrl = new URL(href, host).href;
                items.push({
                    title,
                    link: itemUrl,
                    guid: itemUrl,
                    description: title,
                });
            }

            return {
                title: citytitle,
                link: host,
                item: items,
            };
        } catch {
            // 首页超时/访问失败，返回空列表，避免 503
            return {
                title: `${citytitle}（暂时无法访问）`,
                link: host,
                item: [],
            };
        }
    },
};
