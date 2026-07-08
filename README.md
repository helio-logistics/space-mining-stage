# Space Mining Stage

实时/近实时太空采矿态势可视化舞台，使用 NASA/JPL 数据源驱动近地小天体、飞行器和任务环境状态。

## Run

```bash
npm start
```

Then open `http://localhost:4179`.

## Data Sources

- NASA/JPL SBDB Close-Approach Data API: upcoming NEO close approaches.
- NASA/JPL Horizons API: live spacecraft vectors when available.
- NASA EONET v3: open natural events as mission risk context.
- NASA DONKI: space-weather notifications when EONET is unavailable or as live environment context.

The server caches successful NASA responses and falls back to bundled mission samples when a remote source is unavailable.
