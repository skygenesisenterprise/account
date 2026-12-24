import { addAccountNetworkToRoot } from "@account/server";
import { describe, expect, it } from "vitest";

describe("addAccountNetworkToRoot", () => {
	it("should create network object if networks is undefined", () => {
		const result = addAccountNetworkToRoot(undefined);
		expect(result).toEqual({ "account-network": { external: true } });
	});

	it("should add network to an empty object", () => {
		const result = addAccountNetworkToRoot({});
		expect(result).toEqual({ "account-network": { external: true } });
	});

	it("should not modify existing network configuration", () => {
		const existing = { "account-network": { external: false } };
		const result = addAccountNetworkToRoot(existing);
		expect(result).toEqual({ "account-network": { external: true } });
	});

	it("should add network alongside existing networks", () => {
		const existing = { "other-network": { external: true } };
		const result = addAccountNetworkToRoot(existing);
		expect(result).toEqual({
			"other-network": { external: true },
			"account-network": { external: true },
		});
	});
});
