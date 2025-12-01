import { FastifyRequest, FastifyReply, FastifyInstance, RegisterOptions } from 'fastify';
import { WitAnime } from '../../utils/witanime';
import cache from '../../utils/cache';
import { redis, REDIS_TTL } from '../../main';
import { Redis } from 'ioredis';

const routes = async (fastify: FastifyInstance, options: RegisterOptions) => {
    const witanime = new WitAnime();

    fastify.get('/', (_, rp) => {
        rp.status(200).send({
            intro: `Welcome to the witanime provider: check out the provider's website @ ${witanime.baseUrl}`,
            routes: [
                '/:query',
                '/info',
                '/watch/:episodeId',
            ],
            documentation: 'https://docs.consumet.org/#tag/witanime',
        });
    });

    fastify.get('/:query', async (request: FastifyRequest, reply: FastifyReply) => {
        const query = (request.params as { query: string }).query;
        const page = (request.query as { page: number }).page;

        try {
            let res = redis
                ? await cache.fetch(
                    redis as Redis,
                    `witanime:search:${query}:${page}`,
                    async () => await witanime.search(query, page),
                    REDIS_TTL,
                )
                : await witanime.search(query, page);

            reply.status(200).send(res);
        } catch (err) {
            reply
                .status(500)
                .send({ message: 'Something went wrong. Contact developer for help.' });
        }
    });

    fastify.get('/info', async (request: FastifyRequest, reply: FastifyReply) => {
        const id = (request.query as { id: string }).id;

        if (typeof id === 'undefined')
            return reply.status(400).send({ message: 'id is required' });

        try {
            let res = redis
                ? await cache.fetch(
                    redis as Redis,
                    `witanime:info:${id}`,
                    async () => await witanime.fetchAnimeInfo(id),
                    REDIS_TTL,
                )
                : await witanime.fetchAnimeInfo(id);

            reply.status(200).send(res);
        } catch (err) {
            reply
                .status(500)
                .send({ message: 'Something went wrong. Contact developer for help.' });
        }
    });

    fastify.get(
        '/watch/:episodeId',
        async (request: FastifyRequest, reply: FastifyReply) => {
            const episodeId = (request.params as { episodeId: string }).episodeId;

            if (typeof episodeId === 'undefined')
                return reply.status(400).send({ message: 'episodeId is required' });

            try {
                let res = redis
                    ? await cache.fetch(
                        redis as Redis,
                        `witanime:watch:${episodeId}`,
                        async () => await witanime.fetchEpisodeSources(episodeId),
                        REDIS_TTL,
                    )
                    : await witanime.fetchEpisodeSources(episodeId);

                reply.status(200).send(res);
            } catch (err) {
                reply
                    .status(500)
                    .send({ message: 'Something went wrong. Contact developer for help.' });
            }
        },
    );
};

export default routes;
