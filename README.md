# Property Map — VS Code Workspace

This folder lets you **edit and preview** your Leaflet map for free using **Visual Studio Code** + **Live Server**.

## What you need
- **Visual Studio Code** (free): https://code.visualstudio.com
- **Live Server** extension (free): in VS Code, go to Extensions and install `Live Server` (by Ritwick Dey).

## How to use
1. Download or copy this whole folder to your Mac (e.g., `~/map-workspace`).
2. Put your `properties.geojson` file **into this same folder**.
3. Open VS Code, then **File → Open Folder…** and select this folder.
4. Open `index.html`, then **Right‑click → Open with Live Server**.
   - Your browser opens at a `http://127.0.0.1:5500` URL.
   - Live Server makes `fetch('properties.geojson')` work automatically.
5. You should see your dots. Hover shows a tooltip.

## Customize the look
Open `script.js` and tweak the **CONFIG** block at the top:

```js
const USE_CLUSTER = false;   // true to enable clustering
const DOT_RADIUS = 5;        // visual dot size
const HOVER_RADIUS = 16;     // larger = easier to hover
const DOT_COLOR = '#3388ff'; // change to '#e63946' etc.
```

You can also edit `style.css` to modify tooltip fonts and spacing, or switch the tile layer URL in `script.js`.

## Notes
- Live Server runs a temporary, safe local server so that `fetch()` works. No firewall issues.
- If you enable clustering on very large datasets, interaction will be smoother when zoomed out.
- This setup never overwrites your files. Just refresh the browser after editing.

## Publishing
- When you're happy with the look, you can export a **self‑contained HTML** (inline data) for sharing, or publish the folder to **GitHub Pages** by pushing the files and enabling Pages in repo Settings.
