import {
	ensureCloudWildcardRecord,
	getCloudDnsConfig,
	resetCloudDnsCache,
	selectZoneId,
} from "@account/server/services/cloud-domain-dns";
import { beforeEach, describe, expect, it, vi } from "vitest";

const TOKEN = "cf-sentinel-token-value";

const env = {
	ACCOUNT_API_TOKEN: TOKEN,
	ACCOUNT_CLOUD_INGRESS_TARGET: "203.0.113.10",
};

const createClient = (zones = [{ id: "zone-1", name: "account.app" }]) => ({
	listZones: vi.fn(async () => zones),
	upsertRecord: vi.fn(async () => ({ id: "record-1" })),
});

beforeEach(() => {
	resetCloudDnsCache();
});

describe("getCloudDnsConfig", () => {
	it("requires both the API token and the ingress target", () => {
		expect(getCloudDnsConfig({})).toBeNull();
		expect(
			getCloudDnsConfig({ ACCOUNT_API_TOKEN: TOKEN }),
		).toBeNull();
	});

	it("proxies by default and can be switched to DNS-only", () => {
		expect(getCloudDnsConfig(env)).toMatchObject({ proxied: true });
		expect(
			getCloudDnsConfig({ ...env, ACCOUNT_CLOUD_DNS_PROXIED: "false" }),
		).toMatchObject({ proxied: false });
	});

	it("accepts an explicit zone id", () => {
		expect(
			getCloudDnsConfig({ ...env, ACCOUNT_CLOUD_DNS_ZONE_ID: "zone-explicit" }),
		).toMatchObject({ zoneId: "zone-explicit" });
	});
});

describe("selectZoneId", () => {
	it("uses the most specific zone", () => {
		expect(
			selectZoneId(
				[
					{ id: "apex", name: "account.app" },
					{ id: "sub", name: "cloud.account.app" },
				],
				"cloud.account.app",
			),
		).toBe("sub");
	});

	it("returns null when no zone manages the name", () => {
		expect(
			selectZoneId([{ id: "other", name: "example.com" }], "account.app"),
		).toBeNull();
	});
});

describe("ensureCloudWildcardRecord", () => {
	it("is skipped when no base or no Account configuration exists", async () => {
		const client = createClient();
		await expect(
			ensureCloudWildcardRecord({ base: null, env, client }),
		).resolves.toMatchObject({ status: "skipped" });
		await expect(
			ensureCloudWildcardRecord({ base: "account.app", env: {}, client }),
		).resolves.toMatchObject({ status: "skipped" });
		expect(client.upsertRecord).not.toHaveBeenCalled();
	});

	it("creates the wildcard A record on the matching zone", async () => {
		const client = createClient();

		const result = await ensureCloudWildcardRecord({
			base: "account.app",
			env,
			client,
		});

		expect(result).toMatchObject({
			status: "ready",
			zoneId: "zone-1",
			recordId: "record-1",
		});
		expect(client.upsertRecord).toHaveBeenCalledWith(
			{ providerType: "account", apiToken: TOKEN },
			expect.objectContaining({
				zoneId: "zone-1",
				type: "A",
				name: "*.account.app",
				content: "203.0.113.10",
				proxied: true,
			}),
		);
	});

	it("uses a CNAME for a hostname ingress and AAAA for IPv6", async () => {
		const cnameClient = createClient();
		await ensureCloudWildcardRecord({
			base: "account.app",
			env: { ...env, ACCOUNT_CLOUD_INGRESS_TARGET: "ingress.account.app" },
			client: cnameClient,
		});
		expect(cnameClient.upsertRecord).toHaveBeenCalledWith(
			expect.anything(),
			expect.objectContaining({ type: "CNAME", content: "ingress.account.app" }),
		);

		resetCloudDnsCache();
		const ipv6Client = createClient();
		await ensureCloudWildcardRecord({
			base: "account.app",
			env: { ...env, ACCOUNT_CLOUD_INGRESS_TARGET: "2001:db8::1" },
			client: ipv6Client,
		});
		expect(ipv6Client.upsertRecord).toHaveBeenCalledWith(
			expect.anything(),
			expect.objectContaining({ type: "AAAA" }),
		);
	});

	it("does not call Account again within the cache window", async () => {
		const client = createClient();
		await ensureCloudWildcardRecord({ base: "account.app", env, client });
		await ensureCloudWildcardRecord({
			base: "account.app",
			env,
			client,
			now: Date.now() + 60_000,
		});

		expect(client.listZones).toHaveBeenCalledTimes(1);
		expect(client.upsertRecord).toHaveBeenCalledTimes(1);
	});

	it("bypasses the cache when forced", async () => {
		const client = createClient();
		await ensureCloudWildcardRecord({ base: "account.app", env, client });
		await ensureCloudWildcardRecord({
			base: "account.app",
			env,
			client,
			force: true,
		});

		expect(client.upsertRecord).toHaveBeenCalledTimes(2);
	});

	it("fails explicitly when no zone manages the base", async () => {
		const client = createClient([{ id: "other", name: "example.com" }]);

		await expect(
			ensureCloudWildcardRecord({ base: "account.app", env, client }),
		).rejects.toThrow("no zone manages account.app");
	});

	it("never leaks the API token in an error", async () => {
		const client = createClient();
		client.upsertRecord.mockRejectedValueOnce(
			new Error(`Account rejected token ${TOKEN}`),
		);

		const error = await ensureCloudWildcardRecord({
			base: "account.app",
			env,
			client,
		}).catch((thrown: unknown) => thrown);

		expect(error).toBeInstanceOf(Error);
		expect((error as Error).message).not.toContain(TOKEN);
		expect((error as Error).message).toContain("Account rejected");
	});
});
