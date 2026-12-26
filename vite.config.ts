import react from '@vitejs/plugin-react';
import { existsSync } from 'node:fs';
import { defineConfig, loadEnv, type Plugin } from 'vite';

/** Serves api/ on localhost, the way Vercel does on the live site. Its settings come from .env.local and never reach the page. */
const localApi: Plugin = {
	name: 'local-api',
	apply: 'serve',
	configureServer(server) {
		const { root, mode } = server.config;
		Object.assign(process.env, loadEnv(mode, root, ''));
		server.middlewares.use(async (req, res, next) => {
			const route = /^(\/api(?:\/[a-z]+)+)(?:\?|$)/.exec(req.url ?? '')?.[1];
			if (!route || !existsSync(`${root}${route}.ts`)) return next();
			try {
				const handler = (await server.ssrLoadModule(`${route}.ts`))[req.method ?? 'GET'];
				if (!handler) return void res.writeHead(405).end();
				const body: Buffer[] = [];
				for await (const chunk of req) body.push(chunk);
				const answer: Response = await handler(
					new Request(`http://localhost${req.url}`, {
						method: req.method,
						headers: req.headers as Record<string, string>,
						body: body.length ? Buffer.concat(body) : undefined,
					}),
				);
				res.writeHead(answer.status, Object.fromEntries(answer.headers)).end(Buffer.from(await answer.arrayBuffer()));
			} catch (err) {
				next(err);
			}
		});
	},
};

export default defineConfig({
	plugins: [react(), localApi],
	server: { port: 5173 },
	build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
});
