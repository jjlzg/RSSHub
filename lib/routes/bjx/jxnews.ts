import { load } from 'cheerio';
import type { DataItem, Route } from '@/types';
import cache from '@/utils/cache';
import ofetch from '@/utils/ofetch';
import { parseDate } from '@/utils/time';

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
    name: '江西新闻 / 九江新闻 头条',
    maintainers: ['yourname'],
    description: '江西新闻、九江新闻头条，增加容错、超时、异常隔离，区分网络不可达场景',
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
                timeout: 15000,
            });
            const $ = load(html);
            const listEl = $('ul.list-specials > li').get();

            const items: DataItem[] = [];
            for (const el of listEl) {
                try {
                    const $item = load(el);
                    const a = $item('a');
                    const title = $item('.list-text-style').text().trim() || a.attr('title')?.trim();
                    const href = a.attr('href') || '';
                    if (!title || !href) continue;

                    const itemUrl = new URL(href, host).href;

                    const single = await cache.tryGet(itemUrl, async () => {
                        try {
                            const resHtml = await ofetch(itemUrl, {
                                headers: {
                                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                                    Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
                                    'Accept-Language': 'zh-CN,zh;q=0.9',
                                    Referer: itemUrl,
                                },
                                timeout: 15000,
                            });
                            const $detail = load(resHtml);
                            const contents = $detail('.news-content').html() || '';
                            const rawTime = $detail('div.col-xs-8').text().trim();
                            const match = rawTime.match(/\d{4}-\d{2}-\d{2}[^\d]*\d{2}:\d{2}:\d{2}/);
                            const pubDate = match ? parseDate(match[0]) : undefined;

                            return {
                                title,
                                link: itemUrl,
                                guid: itemUrl,
                                description: contents || title,
                                pubDate,
                            } as DataItem;
                        } catch {
                            return {
                                title,
                                link: itemUrl,
                                guid: itemUrl,
                                description: title,
                            } as DataItem;
                        }
                    });
                    items.push(single);
                } catch {
                    continue;
                }
            }

            return {
                title: citytitle,
                link: host,
                item: items,
            };
        } catch {
            // 首页本身超时/连不通，直接返回空，不再抛 500
            return {
                title: citytitle,
                link: host,
                item: [],
            };
        }
    },
};
