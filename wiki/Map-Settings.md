# Map Settings

The Map tab (Settings → Map) controls which map engine and tile source TREK uses in the Trip Planner, Journey, and **Atlas** maps. Changes take effect after clicking **Save map settings**.

> **Note:** Atlas follows the same provider rules as Trip Planner. When Mapbox or Amap is selected but the required key is missing, Atlas falls back to Leaflet. Offline tile pre-download is only available with the Leaflet renderer.

<!-- TODO: screenshot: map settings panel with provider selection -->

![Map Settings](assets/UsrSettingsMap.png)

## Map provider

Choose the rendering engine:

| Provider | Description |
|----------|-------------|
| **Leaflet** | Classic 2D renderer. Works with any raster tile URL. |
| **Mapbox GL** *(Experimental)* | Vector tiles with 3D buildings and terrain support. Requires a Mapbox access token. |

## Leaflet — tile source

When Leaflet is selected, pick a preset or enter a custom tile URL.

**Built-in presets:**

| Name | URL |
|------|-----|
| OpenStreetMap | `https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png` |
| OpenStreetMap DE | `https://tile.openstreetmap.de/{z}/{x}/{y}.png` |
| CartoDB Light | `https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png` |
| CartoDB Dark | `https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png` |
| Stadia Smooth | `https://tiles.stadiamaps.com/tiles/alidade_smooth/{z}/{x}/{y}{r}.png` |

You can also type any XYZ tile URL directly into the text field.

> **Admin:** The admin can set a default map tile URL for all new users via the **User Defaults** tab in the Admin Panel. See [Admin-Panel-Overview](Admin-Panel-Overview).

## Mapbox GL — access token and style

Enter your **public token** (`pk.*`) from [mapbox.com → Access tokens](https://console.mapbox.com/account/access-tokens/).

Required scopes are:
- STYLES:TILES
- STYLES:READ
- FONTS:READ
- DATASETS:READ
- VISION:READ

If Mapbox GL is selected but no token is saved, the map area shows an empty state with a prompt to configure the token under Settings → Map → Mapbox GL.

**Built-in style presets:**

| Style | Tags |
|-------|------|
| Mapbox Standard | 3D, Apple-like |
| Standard Satellite | 3D, Satellite |
| Streets | 3D, Classic |
| Outdoors | 3D, Terrain |
| Light | 3D, Minimal |
| Dark | 3D, Dark |
| Satellite | 3D, Satellite |
| Satellite Streets | 3D, Satellite |
| Navigation Day | 3D, Apple-like |
| Navigation Night | 3D, Dark |

You can also enter a custom `mapbox://styles/USER/ID` URL directly.

### 3D Buildings & Terrain

Enables pitch and building extrusions on all styles. Terrain elevation (DEM-based height) is additionally applied on satellite styles (`Satellite` and `Satellite Streets`). On non-satellite styles only building extrusions are added; terrain is intentionally omitted on those styles because the elevation data would cause route lines to visually drift away from the HTML place markers.

### High Quality Mode *(Experimental)*

Enables antialiasing and globe projection for sharper edges. May impact performance on lower-end devices.

| **MapLibre GL** *(Experimental)* | OpenFreeMap vector tiles. No token required. |
| **Amap (Gaode)** | China-optimized map via Amap JS API 2.0. Requires Web端 Key + security code. |

## Geo services provider

Independent from the map renderer — controls place search, geocoding, POI explore and routing:

| Provider | Description |
|----------|-------------|
| **Auto** | Uses Amap when Web Service key is set and language is Chinese or default center is in China; otherwise Google (if key set) or OSM |
| **Google** | Google Places API (requires Admin Google Maps key) |
| **OSM** | Nominatim / Overpass (free, global) |
| **Amap** | Amap Web Service (requires Admin Web服务 key; server-side proxy) |

### API keys

| Key | Where | Purpose |
|-----|-------|---------|
| Amap Web端 Key | Settings → Map (per user) | Browser map rendering |
| Amap 安全密钥 | Settings → Map (per user) | Required with Web Key |
| Amap Web服务 Key | Admin → API Keys | Server-side search/geocode/route |

> **Note:** Apply for **Web端** and **Web服务** platform keys at [lbs.amap.com](https://lbs.amap.com). HarmonyOS / Android / iOS keys cannot be used for the web app.

### Content Security Policy (production)

When using Amap as the map provider, the server CSP must allow Amap script and API hosts. TREK's Helmet config (see [Security-Hardening](Security-Hardening)) whitelists:

| CSP directive | Amap-related hosts |
|---------------|-------------------|
| `script-src` | `webapi.amap.com`, `restapi.amap.com`, `mapplugin.amap.com`, `*.amap.com` (plus `'unsafe-eval'` and `'unsafe-inline'` required by the SDK) |
| `connect-src` | `webapi.amap.com`, `restapi.amap.com`, `*.amap.com`, `*.is.autonavi.com` |
| `style-src` | `webapi.amap.com` |

After changing CSP, **redeploy the Node server** — frontend-only updates are not enough.

The Settings map preview uses the same provider as your selection (Amap preview loads the JS API; it no longer falls back to Mapbox when Amap is selected).

## Default map center

Set the default latitude, longitude, and zoom level for the map. You can also click on the map preview to move the center pin.

## See also

- [Map-Features](Map-Features)
- [Admin-Panel-Overview](Admin-Panel-Overview)
- [User-Settings](User-Settings)
