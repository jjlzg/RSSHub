import { load } from 'cheerio';
import type { DataItem, Route } from '@/types';
import ofetch from '@/utils/ofetch';

// 并发控制器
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

// 安全日期转换，避免Invalid Date进入RSS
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
    name: '九江新闻网多栏目聚合（4个栏目全文）',
    maintainers: ['yourname'],
    description: '聚合栏目：2017 / 710 /2013 /666；抓取详情正文、发布时间、来源；全局链接去重',
    handler: async () => {
        const host = 'https://www.jjxw.cn/';
        // 配置需要抓取的栏目路径
        const columnPaths = [
            'column/2017/index.html',
            'column/710/index.html',
            'column/2013/index.html',
            'column/666/index.html'
        ];

        const globalLinkSet = new Set<string>();
        type LinkItem = { title: string; link: string; listDate?: string };
        const allLinkList: LinkItem[] = [];

        // 循环遍历每一个栏目，抓取列表
        for (const colPath of columnPaths) {
            const colUrl = new URL(colPath, host).href;
            try {
                const html = await ofetch(colUrl, {
                    headers: {
                        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
                        'Accept-Language': 'zh-CN,zh;q=0.9',
                        Referer: host,
                    },
                    timeout: 8000,
                });
                const $ = load(html);

                $('ul.article-list > li.article-item.cf').each((_, li) => {
                    const $li = $(li);
                    const $a = $li.find('h3 a');
                    const title = $a.attr('title')?.trim() || $a.text().trim();
                    const href = $a.attr('href');
                    const listDate = $li.find('span.date').text().trim();
                    if (!title || !href) return;

                    const link = new URL(href, host).href;
                    // 全局去重，跨栏目过滤重复新闻
                    if (globalLinkSet.has(link)) return;
                    globalLinkSet.add(link);
                    allLinkList.push({ title, link, listDate });
                });
            } catch {
                // 当前栏目访问失败，跳过，继续下一个栏目
                continue;
            }
        }

        // 并发批量抓取全部详情
        const items = await pLimit(
            allLinkList,
            async ({ title, link, listDate }) => {
                try {
                    const detailHtml = await ofetch(link, {
                        headers: {
                            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                            Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
                            'Accept-Language': 'zh-CN,zh;q=0.9',
                            Referer: host,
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
                    // 详情抓取失败兜底，返回基础信息
                    return { title, link, guid: link, description: title };
                }
            },
            3
        );

        return {
            title: '九江新闻网 - 多栏目聚合',
            link: host,
            item: items,
        };
    },
};
