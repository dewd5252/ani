import axios from 'axios';
import { load } from 'cheerio';

export class WitAnime {
    readonly name = 'WitAnime';
    readonly baseUrl = 'https://witanime.day';
    readonly logo = 'https://witanime.day/wp-content/uploads/2022/03/logo.png';
    readonly classPath = 'ANIME.WitAnime';

    async search(query: string, page: number = 1) {
        const searchUrl = `${this.baseUrl}/?s=${encodeURIComponent(query)}&page=${page}`;
        try {
            const { data } = await axios.get(searchUrl);
            const $ = load(data);
            const results: any[] = [];

            $('.anime-card-container').each((i: number, el: any) => {
                const url = $(el).find('a.overlay').attr('href');
                const id = url?.split('/anime/')[1]?.replace('/', '') || '';
                const title = $(el).find('.anime-card-title h3 a').text().trim();
                const image = $(el).find('.anime-card-poster img').attr('src');
                const type = $(el).find('.anime-card-type a').text().trim();
                const status = $(el).find('.anime-card-status a').text().trim();

                if (id) {
                    results.push({
                        id,
                        title,
                        image,
                        url,
                        type,
                        status,
                    });
                }
            });

            return {
                currentPage: page,
                hasNextPage: $('.pagination .next').length > 0,
                results,
            };
        } catch (err) {
            throw new Error((err as Error).message);
        }
    }

    async fetchAnimeInfo(id: string) {
        const animeUrl = `${this.baseUrl}/anime/${id}`;
        try {
            const { data } = await axios.get(animeUrl);
            const $ = load(data);

            const title = $('h1.anime-details-title').text().trim();
            const image = $('.anime-thumbnail img').attr('src');
            const description = $('.anime-story').text().trim();
            const type = $('.anime-info a[href*="anime-type"]').text().trim();
            const status = $('.anime-info a[href*="anime-status"]').text().trim();
            const genres: string[] = [];
            $('.anime-genres a').each((i: number, el: any) => {
                genres.push($(el).text().trim());
            });

            const episodes: any[] = [];
            const scriptContent = $('script:contains("var encodedEpisodeData")').html();
            if (scriptContent) {
                const match = scriptContent.match(/var encodedEpisodeData = '(.*?)';/);
                if (match && match[1]) {
                    const decoded = Buffer.from(match[1], 'base64').toString('utf-8');
                    const parsedEpisodes = JSON.parse(decoded);
                    parsedEpisodes.forEach((ep: any) => {
                        const epId = ep.url.split('/episode/')[1]?.replace('/', '') || '';
                        episodes.push({
                            id: epId,
                            number: parseInt(ep.number),
                            url: ep.url
                        });
                    });
                }
            }

            return {
                id,
                title,
                image,
                description,
                type,
                status,
                genres,
                episodes: episodes.reverse(),
            };
        } catch (err) {
            throw new Error((err as Error).message);
        }
    }

    async fetchEpisodeSources(episodeId: string) {
        const episodeUrl = `${this.baseUrl}/episode/${episodeId}`;
        try {
            const { data } = await axios.get(episodeUrl);
            const $ = load(data);

            const sources: any[] = [];

            // Extract decoding variables
            const scriptContent = $('script:contains("var _m")').html();
            if (scriptContent) {
                const _mMatch = scriptContent.match(/var _m = ({.*?});/);
                const _tMatch = scriptContent.match(/var _t = ({.*?});/);
                const _sMatch = scriptContent.match(/var _s = (\[.*?\]);/);

                if (_mMatch && _tMatch && _sMatch) {
                    const _m = JSON.parse(_mMatch[1]);
                    const _t = JSON.parse(_tMatch[1]);
                    const _s = JSON.parse(_sMatch[1]);

                    const secret = Buffer.from(_m.r, 'base64').toString('binary');
                    const count = parseInt(_t.l);

                    for (let i = 0; i < count; i++) {
                        const _pMatch = scriptContent.match(new RegExp(`var _p${i} = (\\[.*?\\]);`));
                        if (_pMatch) {
                            const chunks = JSON.parse(_pMatch[1]);
                            const seqRaw = _s[i];

                            const seq = JSON.parse(this.process(seqRaw, secret));
                            const decrypted = chunks.map((chunk: string) => this.process(chunk, secret));

                            const arranged: string[] = [];
                            for (let j = 0; j < seq.length; j++) {
                                arranged[seq[j]] = decrypted[j];
                            }

                            const finalUrl = arranged.join('');

                            // Find the server name for this index
                            const serverName = $(`.download-link[data-index="${i}"] .notice`).text().trim() || `Server ${i + 1}`;

                            sources.push({
                                name: serverName,
                                url: finalUrl,
                                isM3U8: finalUrl.includes('.m3u8'),
                            });
                        }
                    }
                }
            }

            // Also try to get the iframe servers as a fallback or addition
            $('#episode-servers li a').each((i: number, el: any) => {
                const serverName = $(el).find('.ser').text().trim();
                // We prioritize the decoded download links which are direct.
            });

            return {
                headers: { Referer: this.baseUrl },
                sources,
            };
        } catch (err) {
            throw new Error((err as Error).message);
        }
    }

    private process(raw: string, secret: string): string {
        let out = '';
        const data = this.toArray(raw);
        const keylen = secret.length;

        for (let i = 0; i < data.length; i++) {
            out += String.fromCharCode(data[i] ^ secret.charCodeAt(i % keylen));
        }

        return out;
    }

    private toArray(str: string): Uint8Array {
        const bytes = new Uint8Array(str.length / 2);
        for (let i = 0; i < str.length; i += 2) {
            bytes[i / 2] = parseInt(str.substr(i, 2), 16);
        }
        return bytes;
    }
}
