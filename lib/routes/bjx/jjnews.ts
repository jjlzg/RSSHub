import { load } from 'cheerio';
import type { DataItem, Route } from '@/types';
import ofetch from '@/utils/ofetch';

const pLimit = async <T>(
    list: T[],
    worker: (item: T) => Promise<DataItem | null>,
    concurrency = 3
): Promise<DataItem[]> => {
    const queue = [...list];
    const workers = Array.from({ length: concurrency }, async () => {
        const res: DataItem[] = [];
        while (queue.length) {
            const item = queue.shift();
            if (!item) break;
            const r = await worker(item);
            if (r) res.push(r);
        }
        return res;
    });
    return (await Promise.all(workers)).flat();
};

const safeDateToUTC = (raw: string): string | undefined => {
    const d = new Date(raw);
    return Number.isNaN(d.getTime()) ? undefined : d.toUTCString();
};

export const route: Route = {
    path: '/jjnews',
    categories: ['traditional-media'],
    example: '/bjx/jjnews',
    parameters: {},
    features: {
        requireConfig: false,
        requirePuppeteer: false,
        antiCrawler: false,
        supportBT: false,
        supportPodcast: false,
        supportScihub: false,
    },
    name: '九江新闻网 新闻栏目 666（全文）',
    maintainers: ['yourname'],
    description: '栏目 666 列表，抓取详情正文、发布时间、来源',
    handler: async () => {
        const host = 'https://www.jjxw.cn/';
        const pageUrl = new URL('column/666/index.html', host).href;
        try {
            const html = await ofetch(pageUrl, {
                headers: {
                    'User-Agent':
                        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                    Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
                    'Accept-Language': 'zh-CN,zh;q=0.9',
                    Referer: host,
                },
                timeout: 8000,
            });
            const $ = load(html);
            const linkSet = new Set<string>();
            const linkList: { title: string; link: string; listDate?: string }[] = [];

            $('ul.article-list > li.article-item.cf').each((_, li) => {
                const $li = $(li);
                const $a = $li.find('h3 a');
                const title = $a.attr('title')?.trim() || $a.text().trim();
                const href = $a.attr('href');
                const listDate = $li.find('span.date').text().trim();
                if (!title || !href) return;
                const link = new URL(href, host).href;
                if (linkSet.has(link)) return;
                linkSet.add(link);
                linkList.push({ title, link, listDate });
            });

            const items = await pLimit(
                linkList,
                async ({ title, link, listDate }) => {
                    try {
                        const detailHtml = await ofetch(link, {
                            headers: {
                                'User-Agent':
                                    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                                Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
                                'Accept-Language': 'zh-CN,zh;q=0.9',
                                Referer: pageUrl,
                            },
                            timeout: 10000,
                        });
                        const $d = load(detailHtml);

                        let pubDate: string | undefined;
                        const detailDateText = $d('span.date').text().trim();
                        const match = detailDateText.match(/\d{4}-\d{2}-\d{2}(\s+\d{2}:\d{2}(:\d{2})?)?/);
                        if (match) {
                            pubDate = safeDateToUTC(match[0]);
                        } else if (listDate) {
                            pubDate = safeDateToUTC(listDate);
                        }

                        const fromText = $d('span.from').text().trim();
                        const source = fromText.replace(/来源：\s*/, '').trim();
                        const content = $d('div.content').html()?.trim();

                        return {
                            title,
                            link,
                            guid: link,
                            description: content || title,
                            author: source || undefined,
                            pubDate,
                        } satisfies DataItem;
                    } catch {
                        return { title, link, guid: link, description: title };
                    }
                },
                3
            );

            return {
                title: '九江新闻网 - 新闻栏目',
                link: pageUrl,
                item: items,
            };
        } catch {
            return {
                title: '九江新闻网栏目',
                link: pageUrl,
                item: [],
            };
        }
    },
};
