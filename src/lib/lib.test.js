import { describe, expect, it } from "vitest";
import regionsFile from "../../regions.json";
import { searchRegions } from "./search.js";
import { median, pingUrl } from "./ping.js";
import { computeCoverage } from "./liveData.js";
import { frameFor } from "../components/map/geo.js";

const REGIONS = regionsFile.regions;
const byCode = (code) => REGIONS.find((r) => r.regionCode === code);

describe("regions.json", () => {
  it("gives every region valid map coordinates", () => {
    for (const r of REGIONS) {
      expect(r.coordinates, r.regionCode).toHaveLength(2);
      const [lon, lat] = r.coordinates;
      expect(lon, r.regionCode).toBeGreaterThanOrEqual(-180);
      expect(lon, r.regionCode).toBeLessThanOrEqual(180);
      expect(lat, r.regionCode).toBeGreaterThanOrEqual(-90);
      expect(lat, r.regionCode).toBeLessThanOrEqual(90);
    }
  });

  it("has unique region codes", () => {
    expect(new Set(REGIONS.map((r) => r.regionCode)).size).toBe(REGIONS.length);
  });
});

describe("searchRegions", () => {
  it("puts an exact airport match first", () => {
    expect(searchRegions(REGIONS, "FRA")[0].regionCode).toBe("eu-central-1");
  });

  it("matches region codes and countries", () => {
    expect(searchRegions(REGIONS, "us-east-1")[0].airport).toBe("IAD");
    expect(searchRegions(REGIONS, "switzerland").map((r) => r.regionCode)).toContain("eu-central-2");
  });

  it("returns every region for an empty query", () => {
    expect(searchRegions(REGIONS, "")).toHaveLength(REGIONS.length);
  });
});

describe("pingUrl", () => {
  it("builds the endpoint for each public partition", () => {
    expect(pingUrl(byCode("eu-central-1"))).toBe("https://dynamodb.eu-central-1.amazonaws.com/ping");
    expect(pingUrl(byCode("us-gov-west-1"))).toBe("https://dynamodb.us-gov-west-1.amazonaws.com/ping");
    expect(pingUrl(byCode("cn-north-1"))).toBe("https://dynamodb.cn-north-1.amazonaws.com.cn/ping");
    expect(pingUrl(byCode("eusc-de-east-1"))).toBe("https://dynamodb.eusc-de-east-1.amazonaws.eu/ping");
  });

  it("skips private and not-yet-GA regions", () => {
    expect(pingUrl(byCode("us-iso-east-1"))).toBeNull();
    expect(pingUrl(byCode("us-seattle"))).toBeNull();
    expect(pingUrl(byCode("sa-west-1"))).toBeNull();
  });
});

describe("median", () => {
  it("handles odd and even lengths", () => {
    expect(median([30, 10, 20])).toBe(20);
    expect(median([10, 20, 30, 40])).toBe(25);
  });
});

describe("computeCoverage", () => {
  it("reports codes AWS publishes that regions.json lacks, and public regions AWS does not report", () => {
    const services = new Map([["eu-central-1", []], ["xx-new-1", []]]);
    const { missing, stale } = computeCoverage(REGIONS, services, null);
    expect(missing).toEqual([{ code: "xx-new-1", sources: ["services"] }]);
    expect(stale.map((r) => r.regionCode)).toContain("us-east-1");
    expect(stale.map((r) => r.regionCode)).not.toContain("us-iso-east-1");
  });

  it("reports nothing when both sources failed", () => {
    expect(computeCoverage(REGIONS, null, null)).toEqual({ missing: [], stale: [] });
  });
});

describe("frameFor", () => {
  it("zooms in on one point and stays wide for a spread-out set", () => {
    expect(frameFor([[8.68, 50.11]]).zoom).toBeGreaterThan(3);
    expect(frameFor(REGIONS.map((r) => r.coordinates)).zoom).toBe(1);
  });
});
