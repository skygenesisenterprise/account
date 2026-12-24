import { addAccountNetworkToService } from "@account/server";
import { describe, expect, it } from "vitest";

describe("addAccountNetworkToService", () => {
	it("should add network to an empty array", () => {
		const result = addAccountNetworkToService([]);
		expect(result).toEqual(["account-network", "default"]);
	});

	it("should not add duplicate network to an array", () => {
		const result = addAccountNetworkToService(["account-network"]);
		expect(result).toEqual(["account-network", "default"]);
	});

	it("should add network to an existing array with other networks", () => {
		const result = addAccountNetworkToService(["other-network"]);
		expect(result).toEqual(["other-network", "account-network", "default"]);
	});

	it("should add network to an object if networks is an object", () => {
		const result = addAccountNetworkToService({ "other-network": {} });
		expect(result).toEqual({
			"other-network": {},
			"account-network": {},
			default: {},
		});
	});

	it("should not duplicate default network when already present", () => {
		const result = addAccountNetworkToService(["default", "account-network"]);
		expect(result).toEqual(["default", "account-network"]);
	});
});
