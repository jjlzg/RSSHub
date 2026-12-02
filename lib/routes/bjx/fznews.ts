import type { Route } from '@/types';
import { fetch } from '@/utils/fetch';
import * as cheerio from 'cheerio';
import { resolve } from 'url';

export const route: Route = {
    path: '/bjx/fznews/:city/:limit?',
    categories: ['news'],
    example: '/bjx/fznews/fz',
    name: '海峡网 / 闽南网 福建福州新闻',
    maintainers: ['yourname'],
    handler: async (ctx) => {
        const city = ctx.params.city;
        const limit = ctx.params.limit;

        let host: string;
        let citytitle: string;

        if (limit === '25') {
            // 备用源：闽南网 mnw.cn
            if (city === 'fj') {
                host = 'http://www.mnw.cn/news/fj';
                citytitle = '福建新闻-闽南网';
            } else {
                host = 'http://www.mnw.cn/news/fz';
                citytitle = '福州新闻-闽南网';
            }

            const resp = await fetch(host);
            const html = await resp.text();
            const $ = cheerio.load(html);
            const list = $('div.item').slice(0, Number(limit)).get();

            const items = await Promise.all(
                list.map(async (item) => {
                    const $$ = cheerio.load(item);
                    const title = $$('a').text().trim();
                    const itemUrl = resolve(host, $$('a').attr('href') || '');

                    const spanText = $$('span').text().replace('&nbsp;', '');
                    const author = spanText.substring(spanText.indexOf('来源:') + 3).trim();
                    const timeStr = spanText.substring(0, 16) + ':00';

                    const cacheKey = itemUrl;
                    const cached = await ctx.cache.get(cacheKey);
                    if (cached) {
                        return JSON.parse(cached);
                    }

                    const detailResp = await fetch(itemUrl);
                    const detailHtml = await detailResp.text();
                    const $detail = cheerio.load(detailHtml);
                    const contents = $detail('div.icontent').html() || '';

                    const single = {
                        title,
                        link: itemUrl,
                        guid: itemUrl,
                        author,
                        description: contents,
                        pubDate: new Date(timeStr).toUTCString(),
                    };
                    await ctx.cache.set(cacheKey, JSON.stringify(single));
                    return single;
                })
            );

            return {
                title: citytitle,
                link: host,
                item: items,
            };
        } else {
            // 默认源：海峡网 hxnews.com
            if (city === 'fj') {
                host = 'http://m.hxnews.com/news/fj';
                citytitle = '福建新闻-海峡网';
            } else {
                host = 'http://m.hxnews.com/news/fj/fz';
                citytitle = '福州新闻-海峡网';
            }

            const resp = await fetch(host);
            const html = await resp.text();
            const $ = cheerio.load(html);
            const list = $('div.ui-mod-picsummary').get();

            const items = await Promise.all(
                list.map(async (item) => {
                    const $$ = cheerio.load(item);
                    const title = $$('a').attr('title')?.trim() || '';
                    const itemUrl = resolve(host, $$('a').attr('href') || '');

                    const cacheKey = itemUrl;
                    const cached = await ctx.cache.get(cacheKey);
                    if (cached) {
                        return JSON.parse(cached);
                    }

                    const detailResp = await fetch(itemUrl);
                    const detailHtml = await detailResp.text();
                    const $detail = cheerio.load(detailHtml);
                    const contents = $detail('div.add-cont-m').html() || '';

                    const timeStr = $detail('div.nr').eq(1).text().substring(0, 16) + ':00';
                    const author = $detail('div.nr').eq(0).text().trim();

                    const single = {
                        title,
                        link: itemUrl,
                        guid: itemUrl,
                        author,
                        description: contents,
                        pubDate: new Date(timeStr).toUTCString(),
                    };
                    await ctx.cache.set(cacheKey, JSON.stringify(single));
                    return single;
                })
            );

            return {
                title: citytitle,
                link: host,
                item: items,
            };
        }
    },
};
