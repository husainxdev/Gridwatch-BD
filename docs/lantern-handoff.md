# GridWatch BD · Sylhet

[Responsive screens, state components and tokens in Figma](https://www.figma.com/design/axJRTjYzRxmrV4HUqAMWdS?node-id=2-2)

## Layout

| Width | Gutters | Header | Section gap | H1 | H2 |
| --- | --- | --- | --- | --- | --- |
| 360 | 16 | 56 + 64 bottom tabs | 48 | 32/44 | 24/34 |
| 768 | 24 | 64 | 72 | 48/64 | 32/44 |
| 1200+ | 32 | 72 | 96 | 48/64 | 32/44 |

Dimensions are CSS pixels. The content column stops at 1200. The hero and footer backgrounds span the viewport. Use an 8 px grid with 4, 8, 12, 16, 24, 32, 48, 64 and 96 px spacing. Use Anek Bangla ExtraBold for headings and Hind Siliguri Regular or Bold for Bangla body text at 17/28. Timestamps and disclaimers may use 14/22. Form controls use a 12 px radius and a 3 px focus outline. Report actions are 56 px tall. The area pill and shortcut chips are 44 px tall per the specific brief. The general control minimum is 48 px.

## Power and reports

- The opening screen asks for an area. The four shortcuts show the first verified Sylhet wards returned by the catalog. They are not ranked by popularity.
- Read fresh community observations for the selected area. Fewer than three unique reporters, a tie, low confidence, expired data or a failed request keeps the lantern unlit. Explicit text and icons communicate the status. The lit skyline illustrates the selected area's status. Windows do not encode individual properties.
- Each pulse row is a button. The selected row shares the hero snapshot. Decorative animation stops under reduced motion.
- The guest flow stores a device identifier and area locally. The API limits a new observation to one per area per 30 minutes across either report type for the same account or device. Anonymous visitors switching devices cannot be reliably deduplicated. Retry keys prevent duplicate submissions. A temporary rate limit still applies after signing in.
- Offline reports show previous counts with retrieval age when cached. A first visit without a stored copy, blocked storage or low-data mode can limit offline availability. Private account responses stay outside the service worker cache.

## Weather, map and contacts

The server reads [Open-Meteo](https://open-meteo.com/en/docs) for Sylhet every 20 minutes. The weather module suppresses stale or unavailable data. Warnings cover the next two hours and link to [BMD](https://www.bmd.gov.bd/web/en/warning). No weather condition establishes an outage cause.

Location matching is approximate and local to the browser. The user confirms an area. OpenStreetMap loads on request at 360 or 480 px high. The nighttime filter uses Bangladesh time. No authoritative ward polygons or feeder boundaries were supplied. A rain overlay remains optional future work.

Existing contacts carried forward from the project include 999 for immediate danger and 16200, 16899 and 16999 for the listed electricity providers. Confirm the provider on the customer's bill.

## Assets and verification

- See frontend/public/art for SVGs, frontend/app/icon.svg for the favicon and /share-image for the 1200 × 630 PNG. Standalone 24 px icons use currentColor. Website UI also uses the project's Lucide icon library.
- See frontend/src/night.css for the theme. Font subsets retain the source license in public/fonts. Rebuild the Bengali Hind Siliguri subsets using fonttools pyftsubset on @fontsource/hind-siliguri/files/hind-siliguri-bengali-{400,700}-normal.woff2 with --no-hinting --flavor=woff2 --unicodes=U+0980-09FF,U+200C-200D,U+0964-0965.
- Browser tests use simulated observations and intercepted submissions. Figma report counts are examples. The timing check uses Chrome at 360 × 800 with 400 ms latency, 500 kbps down, 250 kbps up and 4× CPU throttling. It is a lab approximation. Test on physical Android hardware before treating the target as met.

