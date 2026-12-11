# Analytics release guide

Vercel Web Analytics counts eligible homepage openings. PostHog handles two explicit export events on the canonical production origin. The [architecture guide](architecture.md#web-analytics) lists their fields and capture boundaries.

## Production configuration

1. In PostHog, enable **Discard client IP data** under **Settings → Project → Privacy** before collecting events. This setting applies to incoming events for the entire PostHog project, including other apps in a shared project. Pahina also disables GeoIP enrichment in each event. [PostHog IP storage settings](https://posthog.com/docs/privacy/data-storage)
2. In Vercel’s **Production** environment, set `VITE_POSTHOG_KEY` to the public project token and `VITE_POSTHOG_REGION` to `us` or `eu` to match the ingest region. The build defaults to `us`. Vite includes the public token in the client bundle. The GitHub Actions production build pulls these variables from Vercel. Leave the token empty to disable PostHog at the next build.
3. After the production deployment, open the canonical site in an isolated browser session that permits analytics. Download a sample resume and open **Print / save as PDF**. Confirm the respective `download_started` and `print_requested` events in PostHog, filtered by `app = pahina`. Compare the fields with the architecture guide.
4. For reports, use **Total count** and filter each insight by `app = pahina`. Break downloads down by `format`, `source`, or `container`. A new random ID per event keeps the data suitable for event totals.

The browser sends events directly to PostHog. Global Privacy Control, Do Not Track, and offline use skip capture. Browser blockers can also prevent delivery. Downloads and print continue normally in each case.
