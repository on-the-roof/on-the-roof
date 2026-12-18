# On the Roof

A rooftop on the hillside above West Lake, Hangzhou, that lives on the real sky.

**Live:** https://ontheroof.me

Open it and you see West Lake as it is right now: the sun where it actually is over Hangzhou, today's weather from a live forecast, the boats and walkers a weekday or a national holiday would bring, the lamps along Beishan Road coming on after sunset. A small white cat lives on the roof. There is a record shelf, and the EP *Tuesday at Ten* plays from it.

Plain HTML, CSS and ES modules. One WebGL canvas, six 2D canvases, no framework, no build step.

## Run it

Any static file server works. ES modules and the module worker need to be served over HTTP; opening `index.html` directly from disk will not work.

```bash
python3 -m http.server 8000
```

Then visit port 8000 in your browser.

Weather comes from [Open-Meteo](https://open-meteo.com) (no key needed). The EP streams from `media.ontheroof.me`; everything else is in this repository.

## Play with the world

Click the **Live** pill in the bottom-right corner (or press `C`) to open the panel:

- **Mode:** Live, Morning, Sunset (the moment today's sun drops to 3°), Night
- **Time:** drag through all 24 hours
- **Weather:** clear, cloudy, mist, rain, snow

Keys: `C` panel · `D` record shelf · `H` just the view · `A` clear 10:00 · `N` night · `R` rain · `S` snow · `Shift+G` a gust of wind · `Esc` close.

URL parameters, handy for comparing states side by side:

| Parameter | Example | Effect |
|---|---|---|
| `time` | `?time=17.4` | fixed hour (0–24) |
| `weather` | `?weather=snow` | `clear` `cloudy` `fog` `rain` `snow` |
| `crowd` | `?time=15&crowd=3` | crowd level 0–3, with a fixed `time` |
| `residual` | `?residual=0.4` | snow left after snowfall (0–0.5) |
| `lab` | `?lab` | extra panel rows: crowd, cat actions, sun altitude |

## How it fits together

Everything reads from one object, `worldState` in `js/world-state.js`. Only two things write to it: the live clock and weather, and the panel. Dragging the time slider sets `live = false` and changes `hour`; the whole world follows.

```
real world ──► worldState ──► light ──► every layer
 sun, moon       one shared     one       WebGL sky and lake,
 weather         state          palette   relit painted layers,
 holidays                                 boats, walkers, birds, cat
```

### 1. World truth: `js/world-state.js`

- Sun altitude and azimuth from an astronomical formula (about 0.2° accuracy) for the rooftop's latitude and longitude in `js/config.js`.
- Moon phase from a known new moon; the moon's place on its arc is borrowed into the south-west view.
- Live weather from Open-Meteo every 15 minutes: cloud cover by height, visibility, wind, the last 48 hours of snowfall, today's sunrise and sunset.
- China's public holidays and make-up workdays decide how busy the lake is, from weekday to Golden Week.
- Live data is softened for the picture: haze stays light enough to keep Leifeng Pagoda visible, storms are drawn as moderate rain, a typhoon as a strong wind.
- A new weather type has to be read twice in a row before it switches, and continuous values ease over 8 seconds.
- After snow, a thin layer stays and melts over 48 hours, faster above 6°C.

### 2. One light: `js/world-light.js`

- `sampleSkyColors()` blends sky palettes by sun altitude, then mutes them for weather.
- `computeWorldLight()` turns the sky into one light package: sun strength and colour, ambient colour and exposure, backlight at sunset, aerial-perspective fog, wetness, snow cover.
- `gradeLayer()` relights each painted bitmap with that package: exposure, contrast, saturation, depth haze, wet leaves, a thin snow edge. Far hills, the causeways, Beishan Road, the ginkgo and the roof all share it, so nothing looks pasted on.

### 3. Sky and lake: `js/sky-water-gl.js`

A single fragment shader: scattering sky, four kinds of cloud blending into each other, moon and stars, the lake's soft waves, the sunset glint and the pagoda's night reflection.

### 4. The scene

| Path | What it does |
|---|---|
| `js/main.js` | entry point, canvas stack, frame loop and caching |
| `js/assets.js`, `js/lake/` | West Lake layers baked under the current light: hills, Gushan, islets, Su and Bai causeways, reflections (in a worker when available) |
| `js/westlake-scene.js`, `js/lake/traffic.js` | boats and walkers, scheduled by hour and crowd level |
| `js/sky-director.js`, `js/atmo-fx.js` | when birds, planes and meteors appear; how they, the kites, rain, snow and falling leaves are drawn |
| `js/roof-scene.js`, `js/roof/` | the rooftop: floor, railing, ginkgo, planter, puddles, lamps, shadows |
| `js/cat-life.js` | the white cat: an autonomous state machine with sixteen behaviours |
| `js/disc-shelf.js`, `js/album-scene.js`, `js/audio-ui.js` | the record shelf, songs that carry the roof to their own hour and weather, ambient sound and the panel |

Frame budget: falling rain and snow at 60 fps, life on the lake and roof at 30 fps, the WebGL sky at 15 fps. Static layers are only re-baked when the light changes.

The comments in the code are in Chinese. A few refer to design notes that are not part of this repository.

## License

- **Code** (everything outside `assets/`): MIT. See `LICENSE`. The MIT License covers the code only.
- **Artwork** (everything in `assets/`): all rights reserved, not covered by `LICENSE`. It is here so the site runs from a clone. Please do not reuse it. See `assets/LICENSE.md`.
- **Fonts:** Jost and Cormorant Garamond, SIL Open Font License.

---

## 中文说明

杭州西湖北岸山坡上的一块天台，跟着真实的天过日子。线上地址：https://ontheroof.me

打开时看到的就是此刻的西湖：太阳在杭州此刻真实的位置，天气取自实时预报，湖上的船和堤上的人按工作日或节假日安排，日落后北山街亮灯。天台上住着一只小白猫，唱片架上可以听 EP《Tuesday at Ten》。

纯 HTML、CSS 和 ES 模块，一块 WebGL 画布加六块 2D 画布，没有框架，没有构建步骤。用任意静态服务器打开即可，例如 `python3 -m http.server 8000`。

**结构：** 整个场景只读一份 `worldState`（`js/world-state.js`）。写它的只有实况时钟与天气、右下角面板两处。真实天文、天气和节假日写入这份状态，`js/world-light.js` 把它算成一套光，WebGL 天空与湖面、每一层画、船、行人、飞鸟和猫都用这一套光。

**授权：** 代码用 MIT；`assets/` 里的画作保留所有权利，只供本地运行和学习，请勿另作他用；字体沿用 SIL OFL。
