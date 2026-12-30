# Badger State Game Day

One page for the Green Bay Packers, Milwaukee Brewers, and Wisconsin Badger football, men's basketball and women's volleyball: next game, TV network, schedule, results, standings, news and highlights.

- `public/` is the web page. `public/data.json` is what it shows.
- `update.mjs` collects the data. It needs no passwords or keys.
- `calendar.mjs` makes the calendar files behind the page's reminder buttons.
- `.github/workflows/update.yml` runs it every hour and publishes the page.

## One-time setup
1. In **Settings > Pages**, set **Source** to **GitHub Actions**.
2. In **Actions > Update and publish**, select **Run workflow**.
3. The page's link appears in **Settings > Pages**.

## If something looks wrong
- The page shows a yellow notice when its data is more than a day old.
- Open the **Actions** tab. A red run shows what failed. If a source is down, that team keeps its last good data.
- To change a team, edit the `TEAMS` list at the top of `update.mjs`.

Data comes from ESPN's public feeds, which are unofficial and can change, plus the Packers.com, MLB.com and Badger of Honor news feeds. This is a fan page, not affiliated with any team, league or news site.
