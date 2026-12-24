import http from "node:http";
import { config } from "dotenv";
import next from "next";
import packageInfo from "../package.json";

config({ path: ".env" });
const PORT = Number.parseInt(process.env.PORT || "3000", 10);
const HOST = process.env.HOST || "0.0.0.0";
const dev = process.env.NODE_ENV !== "production";

// Next 16 defaults the dev bundler to Turbopack even for a custom server.
// Pin webpack in dev unless TURBOPACK=1 is requested explicitly.
if (dev && process.env.TURBOPACK !== "1") {
	process.env.TURBOPACK = "";
}
const app = next({ dev, turbopack: process.env.TURBOPACK === "1" });
const handle = app.getRequestHandler();

const isApiRoute = (url: string | undefined) =>
	url === "/api" ||
	url?.startsWith("/api/") === true ||
	url?.startsWith("/api?") === true;

void app.prepare().then(() => {
	console.log("Running AccountVersion: ", packageInfo.version);
	const server = http.createServer((req, res) => {
		if (process.env.ACCOUNT_ROLE === "api" && !isApiRoute(req.url)) {
			res.statusCode = 404;
			res.setHeader("content-type", "application/json; charset=utf-8");
			res.end(
				JSON.stringify({
					error: "Not Found",
					message: "The dashboard is served by the client service.",
				}),
			);
			return;
		}
		handle(req, res);
	});

	server.listen(PORT, HOST, () => {
		console.log(`Server listening on http://${HOST}:${PORT}`);
	});
});
