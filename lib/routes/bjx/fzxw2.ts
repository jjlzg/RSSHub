import { load } from 'cheerio';
import type { DataItem, Route } from '@/types';
import cache from '@/utils/cache';
import ofetch from '@/utils/ofetch';
import { getRouteLimit } from '@/utils/route-limit';
import { parseDate } from '@/utils/time';
import { resolve } from 'url';

export const route: Route = {
    path: '/fzxw2',
    categories: ['traditional-media'],
    example: '/bjx/fzxw2',
    parameters: {},
    features: {
        requireConfig: false,
        requirePuppeteer: false,
        antiCrawler: false,
        supportBT: false,
        supportPodcast: false,
        supportScihub: false,
    },
    name: '福州新闻网 - 要闻快讯',
    maintainers: ['yourname'],
    description: '仅抓取要闻快讯栏目，提取完整详情正文，不抓取其他板块新闻',
    handler: async (ctx) => {
        const routeLimit = getRouteLimit(ctx);
        // 要闻快讯列表页
        const listUrl = 'http://news.fznews.com.cn/ywkx/list.shtml';
        const html = await ofetch(listUrl, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
            },
            timeout: 8000
        });
        const $ = load(html);
        const set = new Set<string>();
        const list: DataItem[] = [];

        // 适配要闻快讯列表的链接选择器，根据页面实际列表调整
        $('ul li a').each((_, el) => {
            const href = $(el).attr('href') || '';
            const link = resolve(listUrl, href);
            // 过滤非新闻详情链接
            if (!link.endsWith('.shtml')) return;
            const title = $(el).text().trim();
            if (title && !set.has(link)) {
                set.add(link);
                list.push({
                    title,
                    link,
                    guid: link,
                });
            }
        });

        const itemsRaw = list.slice(0, routeLimit);
        const items: DataItem[] = [];

        // 串行逐个请求详情，带重试
        for (const item of itemsRaw) {
            const processedItem = await cache.tryGet(item.link!, async () => {
                let detailHtml: string | null = null;
                for (let retry = 0; retry <= 2; retry++) {
                    try {
                        detailHtml = await ofetch(item.link!, {
                            headers: {
                                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
                            },
                            timeout: 8000
                        });
                        break;
                    } catch (err) {
                        if (retry >= 2) {
                            console.error(`Request ${item.link} fail:`, err);
                        }
                        await new Promise(r => setTimeout(r, 1200));
                    }
                }

                if (!detailHtml) {
                    item.description = '【请求超时，详情加载失败，请访问原文链接阅读】';
                    return item;
                }

                const $detail = load(detailHtml);
                let contentHtml = $detail('section.neiRong').html()
                    || $detail('.neiRong').html()
                    || $detail('#article').html()
                    || '';

                if (contentHtml) {
                    const tmp = load(contentHtml);
                    tmp('svg,._135editor section[style*="background-color:#fff5f4"]').remove();
                    contentHtml = tmp.html() || '';
                }
                item.description = contentHtml || '【正文提取失败，可点击链接查看原文】';

                const timeText = $detail('section.fenXian span').first().text().trim();
                if (timeText) {
                    item.pubDate = parseDate(timeText, 8);
                }
                return item;
            });
            items.push(processedItem);
            await new Promise(r => setTimeout(r, 600));
        }

        return {
            title: '福州新闻网 - 要闻快讯',
            link: listUrl,
            item: items,
        };
    },
};
