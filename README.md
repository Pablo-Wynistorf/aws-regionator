# AWS Regionator

Search AWS regions by airport code, region code, city or country, see them on a world map, and measure the latency from your browser to each region.

## Develop

```sh
npm ci
npm run dev     # http://127.0.0.1:5173
npm test
npm run build   # output in dist/
```

GitHub Pages builds and deploys `dist/` on every push to `main` (`.github/workflows/static.yml`).

## Data

- `regions.json`: community-maintained region metadata. `coordinates` is `[longitude, latitude]` of the data-center metro area and places the dot on the map.
- Map: Natural Earth via [world-atlas](https://github.com/topojson/world-atlas), drawn with d3-geo.
- Latency: `GET https://dynamodb.<region>.<partition domain>/ping` from the browser. One warm-up request, then the median of 3. ISO, retail and not-yet-GA regions have no public endpoint.

## UI components

`src/components/reactbits/` holds unmodified components from [React Bits](https://reactbits.dev) (Aurora, GradientText, ShinyText, CountUp, SpotlightCard), under their license in that folder.
