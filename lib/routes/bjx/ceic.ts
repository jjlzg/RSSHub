import { load } from 'cheerio';
import type { DataItem, Route } from '@/types';
import cache from '@/utils/cache';
import ofetch from '@/utils/ofetch';
import { parseDate } from '@/utils/time';

export const route: Route = {
    path: '/ceic/:cat',
    categories: ['traditional-media'],
    example: '/ceic/group',
    parameters: {
        cat: {
            description: '栏目：group集团要闻，general综合新闻',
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
    name: '国家能源集团官网新闻',
    maintainers: ['yourname'],
    description: '集团要闻 / 综合新闻，group=集团要闻；general=综合新闻',
    handler: async (ctx) => {
        const cat = ctx.req.param('cat');
        let host: string;
        let channelTitle: string;

        if (cat === 'general') {
            // 综合新闻
            host = 'https://www.ceic.com/gjnyjtww/newCE0302/newlistcom.shtml';
            channelTitle = '国家能源集团 - 综合新闻';
        } else {
            // 默认集团要闻
            host = 'https://www.ceic.com/gjnyjtww/newCE0301/newlistcom.shtml';
            channelTitle = '国家能源集团 - 集团要闻';
        }

        const html = await ofetch(host, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            },
            timeout: 8000,
        });
        const $ = load(html);
        const listEl = $('.list1 > .item').get();

        const items: DataItem[] = [];
        for (const el of listEl) {
            try {
                const $item = load(el);
                const a = $item('a');
                const title = a.attr('title')?.trim() || '';
                const href = a.attr('href') || '';
                const itemUrl = new URL(href, host).href;

                const single = await cache.tryGet(itemUrl, async () => {
                    const detailHtml = await ofetch(itemUrl, {
                        headers: {
                            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                        },
                        timeout: 8000,
                    });
                    const $detail = load(detailHtml);

                    const detailTitle = $detail('.c_h46').text().trim() || title;
                    let author = '';
                    $detail('.tit span').each((_, span) => {
                        const t = $detail(span).text().trim();
                        if (t.startsWith('文：')) {
                            author = t.replace(/^文：/, '').trim();
                        }
                    });

                    let pubDateStr = '';
                    $detail('span').each((_, span) => {
                        const t = $detail(span).text().trim();
                        if (t.startsWith('发布时间：')) {
                            pubDateStr = t.replace(/^发布时间：/, '').trim();
                        }
                    });
                    const pubDate = parseDate(pubDateStr);
                    const content = $detail('.tet').html() || '';

                    return {
                        title: detailTitle,
                        link: itemUrl,
                        guid: itemUrl,
                        author,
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
            title: channelTitle,
            link: host,
            item: items,
        };
    },
};
