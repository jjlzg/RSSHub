import { load } from 'cheerio';
import type { DataItem, Route } from '@/types';
import cache from '@/utils/cache';
import ofetch from '@/utils/ofetch';
import { getRouteLimit } from '@/utils/route-limit';
import { parseDate } from '@/utils/time';
import { resolve } from 'url';

export const route: Route = {
    path: '/fznews/:city/:limit?',
    categories: ['traditional-media'],
    example: '/bjx/fznews/fz',
    parameters: { city: 'fj=福建，fz=福州' },
    features: {
        requireConfig: false,
        requirePuppeteer: false,
        antiCrawler: false,
        supportBT: false,
        supportPodcast: false,
        supportScihub: false,
    },
    name: '海峡网 / 闽南网 福建新闻',
    maintainers: ['yourname'],
    description: `city：fz 福州 / fj 福建；limit=25 切换闽南网源`,
    handler: async (ctx) => {
        const city = ctx.req.param('city');
        const limit = ctx.req.param('limit');
        const routeLimit = getRouteLimit(ctx);

        let host: string;
        let citytitle: string;

        if (limit === '25') {
            // 闽南网
            if (city === 'fj') {
                host = 'http://www.mnw.cn/news/fj';
                citytitle = '福建新闻-闽南网';
            } else {
                host = 'http://www.mnw.cn/news/fz';
                citytitle = '福州新闻-闽南网';
            }

            const html = await ofetch(host);
            const $ = load(html);
            const list = $('div.item')
                .toArray()
                .slice(0, routeLimit)
                .map((item): DataItem => {
                    const $$ = load(item);
                    const title = $$('a').text().trim();
                    const itemUrl = resolve(host, $$('a').attr('href') || '');
                    const spanText = $$('span').text().replace('&nbsp;', '');
                    const author = spanText.includes('来源:') ? spanText.substring(spanText.indexOf('来源:') + 3).trim() : '';
                    const timeRaw = spanText.substring(0, 16);
                    return {
                        title,
                        link: itemUrl,
                        guid: itemUrl,
                        author,
                        pubDate: parseDate(timeRaw, 8),
                    };
                });

            const items = await Promise.all(
                list.map((item) =>
                    cache.tryGet(item.link!, async () => {
                        const detailHtml = await ofetch(item.link!);
                        const $detail = load(detailHtml);
                        item.description = $detail('div.icontent').html() || '';
                        return item;
                    })
                )
            );

            return {
                title: citytitle,
                link: host,
                item: items,
            };
        } else {
            // 海峡网
            if (city === 'fj') {
                host = 'http://m.hxnews.com/news/fj';
                citytitle = '福建新闻-海峡网';
            } else {
                host = 'http://m.hxnews.com/news/fj/fz';
                citytitle = '福州新闻-海峡网';
            }

            const html = await ofetch(host);
            const $ = load(html);
            const list = $('div.ui-mod-picsummary')
                .toArray()
                .slice(0, routeLimit)
                .map((item): DataItem => {
                    const $$ = load(item);
                    const title = $$('a').attr('title')?.trim() || '';
                    const itemUrl = resolve(host, $$('a').attr('href') || '');
                    const timeRaw = $$('div.nr').eq(1).text().substring(0, 16);
                    const author = $$('div.nr').eq(0).text().trim();
                    return {
                        title,
                        link: itemUrl,
                        guid: itemUrl,
                        author,
                        pubDate: parseDate(timeRaw, 8),
                    };
                });

            const items = await Promise.all(
                list.map((item) =>
                    cache.tryGet(item.link!, async () => {
                        const detailHtml = await ofetch(item.link!);
                        const $detail = load(detailHtml);
                        item.description = $detail('div.add-cont-m').html() || '';
                        return item;
                    })
                )
            );

            return {
                title: citytitle,
                link: host,
                item: items,
            };
        }
    },
};
