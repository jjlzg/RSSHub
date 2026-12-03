import { load } from 'cheerio';
import type { DataItem, Route } from '@/types';
import cache from '@/utils/cache';
import ofetch from '@/utils/ofetch';
import { parseDate } from '@/utils/time';

export const route: Route = {
    path: '/ceic_zp',
    categories: ['other'],
    example: '/bjx_ceic_zp',
    parameters: {},
    features: {
        requireConfig: false,
        requirePuppeteer: false,
        antiCrawler: false,
        supportBT: false,
        supportPodcast: false,
        supportScihub: false,
    },
    name: '国家能源招聘公告',
    maintainers: ['yourname'],
    description: 'https://zhaopin.chnenergy.com.cn/annc/annclist 招聘公告列表',
    handler: async () => {
        const host = 'https://zhaopin.chnenergy.com.cn/annc/annclist';
        const html = await ofetch(host, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            },
            timeout: 8000,
        });
        const $ = load(html);
        const listEl = $('.list-group-item').get();

        const items: DataItem[] = [];
        for (const el of listEl) {
            try {
                const $item = load(el);
                const a = $item('a');
                const title = a.text().trim() || '';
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

                    const content = $detail('div.container.xy_bg').html() || '';
                    // 如果后续你要启用发布时间，自行调整选择器
                    // const timeText = $detail('div.col-xs-8').text().trim();
                    // const pubDate = parseDate(timeText);

                    return {
                        title,
                        link: itemUrl,
                        guid: itemUrl,
                        description: content || '【正文抓取失败】',
                        // pubDate,
                    } as DataItem;
                });
                items.push(single);
            } catch {
                continue;
            }
        }

        return {
            title: '国电招聘',
            link: host,
            item: items,
        };
    },
};
