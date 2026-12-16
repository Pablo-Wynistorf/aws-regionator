import { LIVE_ENDPOINTS } from "./liveData.js";

/**
 * Builds a self-contained prompt an AI model can act on to update regions.json.
 * @param {object[]} regions Local regions, used for the schema example.
 * @param {{ missing: object[], stale: object[] }} coverage Result of computeCoverage.
 * @returns {string}
 */
export function buildAiPrompt(regions, { missing, stale }) {
  const sample = regions.find((r) => r.regionCode === "eu-central-1") || regions[0];
  const missingList = missing.map((m) => `- ${m.code}  (reported by: ${m.sources.join(", ")})`).join("\n") || "(none)";
  const staleList = stale.map((s) => `- ${s.airport} / ${s.regionCode} - ${s.longName}`).join("\n") || "(none)";

  return `You are helping maintain a community-curated AWS regions JSON file for a tool called "AWS Regionator".

## Context

The file \`regions.json\` contains metadata for every AWS region: airport code, region code, long name, partition, scope, city, country, timezone, launch date, physical availability zone codes, search aliases and map coordinates.

Two AWS public endpoints are used to detect drift:
- ${LIVE_ENDPOINTS.services}  (service availability)
- ${LIVE_ENDPOINTS.ipRanges}  (IP prefix assignments)

## Regions present in AWS data but MISSING from regions.json (${missing.length})

${missingList}

## Entries in regions.json NOT reported by either AWS endpoint (${stale.length})

${staleList}

## Your task

1. For each MISSING region code above, research it and produce a complete JSON object matching the schema below.
2. For each NOT-REPORTED entry, either confirm it is still correct (explain why, e.g. "retail region, not public") or flag it as incorrect with a suggested fix.

Return ONLY:
- A JSON array of new entries to INSERT into the \`regions\` array of regions.json.
- A short bullet list of recommended edits/removals for the not-reported entries.

## Required schema (one entry per region)

- airport (string, 3-letter IATA-style airport code closest to the region's data center city)
- regionCode (string, e.g. "us-east-1")
- longName (string, official name like "US East (N. Virginia)")
- partition: "aws" | "aws-cn" | "aws-us-gov" | "aws-iso" | "aws-iso-b" | "aws-iso-e" | "aws-iso-f" | "aws-eusc"
- scope: "commercial" | "commercial-optin" | "govcloud" | "china" | "iso" | "sovereign" | "retail"
- city (string)
- country (string, full name)
- countryCode (string, ISO 3166-1 alpha-2)
- timezone (string, IANA format like "Europe/Berlin")
- status: "GA" | "BUILD" | "CLOSING" | "CLOSED"
- launchDate (string, ISO date "YYYY-MM-DD")
- availabilityZones (string[], physical AZ codes like "FRA52"; use [] if unknown)
- aliases (string[], alternative search terms users might type)
- coordinates ([longitude, latitude] of the data-center metro area, 2 decimals)

## Reference example

\`\`\`json
${JSON.stringify(sample, null, 2)}
\`\`\`

## Output format

\`\`\`json
[
  { ...new region 1... }
]
\`\`\`

Followed by (if applicable):

**Not-reported entries review:**
- <airport> / <regionCode>: <keep | remove | update, with reason>

Append the new entries to the \`regions\` array in \`regions.json\`, keeping the array sorted by airport code.`;
}
