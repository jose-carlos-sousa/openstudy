import { defineConfig } from "cf/config";

export default defineConfig({
	worker: {
		name: "openstudy",
		compatibilityDate: "2026-12-01",
		entrypoint: "worker/index.ts",
		observability: {
			enabled: true,
		},
		assets: {
			notFoundHandling: "single-page-application",
			runWorkerFirst: [
				"/api/*",
			],
		},
	},
});
