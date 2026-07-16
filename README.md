# Space Mining Stage

以 NASA/JPL 实时数据驱动的沉浸式近地小行星三维探索器。页面使用真实轨道元素传播目标位置，并将实时接近目标与 Bennu、Itokawa、Eros、Vesta 四个精选形状模型合并展示。

界面复用本地 RE8CH Navigator 与 Footer 品牌组件，星图操作面板采用深色 Liquid Glass 视觉体系。`/mission.html` 提供独立的转移路线与任务经济情景测算。

## Run

```bash
npm install
npm start
```

打开 `http://localhost:4179`。

## Verify

```bash
npm run check
npm test
```

## Data and model sources

- NASA/JPL CNEOS Close-Approach Data API：未来 180 天近地接近事件。
- NASA/JPL SBDB Query API：轨道六根数、直径、SMASSII/Tholen 谱型、反照率、自转周期和观测质量。
- NASA/JPL Horizons：精选任务飞行器背景状态；不可用时不影响主场景。
- NASA DONKI：太阳活动通告状态。
- NASA/JPL 3D Resources：Bennu、Itokawa、Eros、Vesta 形状模型。

实时目标没有权威形状模型时使用基于 designation 固定种子的程序化岩石。程序化外观只用于视觉辨识，不表示真实地貌、光谱或矿物组成。天体尺寸和场景距离采用非线性展示比例。

资源色轴是由光谱分类生成的 0–100 代理指数，不是铁、金、稀土或水的实测质量百分比。任务经济页采用 SpaceX 2026 公开 Falcon 9 / Rideshare 价格规则；深空推进、捕获、返航、商品品位与公允价格均作为独立、可编辑的情景假设。

## Main interface

- `GET /api/nasa/mission-data`：实时目标、精选目标、轨道、模型、质量和来源状态。
- `GET /api/health`：服务健康状态。
- `/mission.html`：Earth → 小行星 → Earth 概念路线、Δv 代理值、过程成本与地面公允价值情景。

服务会缓存成功的 NASA/JPL 响应；单一数据源失败时使用已有缓存或精选目标降级，不阻塞页面进入三维场景。
