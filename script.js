// ---- CONFIG ----
const TILE_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
const TILE_ATTR = '&copy; OpenStreetMap contributors';

// ---- MAP ----
const map = L.map('map', { preferCanvas: true });
const baseTiles = {
  'osm': L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; OpenStreetMap contributors'
  }),
  'carto-light': L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png', {
    maxZoom: 20,
    attribution: '&copy; OpenStreetMap contributors &copy; CARTO'
  }),
  'carto-dark': L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
    maxZoom: 20,
    attribution: '&copy; OpenStreetMap contributors &copy; CARTO'
  }),
  'esri': L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
    maxZoom: 19,
    attribution: 'Tiles &copy; Esri'
  }),
  'toner-lite': L.tileLayer('https://stamen-tiles.a.ssl.fastly.net/toner-lite/{z}/{x}/{y}.png', {
    maxZoom: 20,
    attribution: 'Map tiles by Stamen, Data &copy; OpenStreetMap'
  }),
};

let currentBase = baseTiles['osm'].addTo(map);
function setBase(name) {
  if (currentBase) map.removeLayer(currentBase);
  currentBase = baseTiles[name] || baseTiles['osm'];
  currentBase.addTo(map);
}
// Default view; we'll fit to data after load
map.setView([39.5, -98.35], 5);

// Small debug badge
(function addBadge(){
  const div = document.createElement('div');
  div.id = 'debug-badge';
  div.style.cssText = 'position:absolute;top:10px;left:10px;background:#0009;color:#fff;padding:6px 8px;border-radius:6px;font:12px/1.2 system-ui;z-index:9999';
  div.textContent = 'Loading…';
  document.body.appendChild(div);
})();

function setBadge(text) {
  const d = document.getElementById('debug-badge');
  if (d) d.textContent = text;
}

// ---- FETCH + DRAW ----
(async () => {
  // Resolve URL relative to current page and avoid cache
  const GEO_URL = new URL('./properties.geojson', window.location.href);
  console.log('Fetch URL:', GEO_URL.href);

  let resp;
  try {
    resp = await fetch(GEO_URL, { cache: 'no-store' });
  } catch (e) {
    console.error('Fetch threw error:', e);
    alert('Could not load properties.geojson — fetch error (see console).');
    setBadge('Fetch error');
    return;
  }

  console.log('HTTP status:', resp.status, resp.statusText);
  if (!resp.ok) {
    const txt = await resp.text().catch(()=>'');
    console.error('Non-200 response body (first 200 chars):\n', txt.slice(0,200));
    alert(`Could not load properties.geojson — ${resp.status} ${resp.statusText}`);
    setBadge(`HTTP ${resp.status}`);
    return;
  }

  // Try parse JSON (robust)
  let data;
  try {
    const ctype = resp.headers.get('content-type') || '';
    console.log('Content-Type:', ctype);

    let text = await resp.text();

    // If it looks like HTML, show first line to reveal server error
    if (/^\s*</.test(text)) {
      console.error('Response is HTML (likely an error page). First 200 chars:\n', text.slice(0,200));
      alert('properties.geojson request returned HTML (probably a 404/410). Check the path and which folder Live Server is serving.');
      setBadge('Wrong path / HTML');
      return;
    }

    // Strip UTF-8 BOM if present
    text = text.replace(/^\uFEFF/, '');

    try {
      data = JSON.parse(text);
    } catch (strictErr) {
      console.warn('Strict JSON.parse failed; attempting response.json() fallback:', strictErr.message);
      const re = await fetch(new URL('./properties.geojson', window.location.href), { cache: 'no-store' });
      data = await re.json(); // will throw if invalid JSON
    }
  } catch (e) {
    console.error('JSON parse error (after guards):', e);
    alert('properties.geojson is not valid JSON (see console).');
    setBadge('JSON parse error');
    return;
  }

  // ------------ SETTINGS & RENDER ------------
  const settings = {
    radius: 6,
    stroke: '#3388ff',
    fill: '#3388ff',
    fillOpacity: 0.85,
    weight: 1,
    filterProp: null,
    min: null,
    max: null,
    cluster: false, // toggle via checkbox
  };

  const $ = (id) => document.getElementById(id) || null;

  let geojsonRaw = data; // original data
  let layer = null;      // current Leaflet layer or cluster group

  function passesFilter(f) {
    if (!settings.filterProp) return true;
    const v = f?.properties?.[settings.filterProp];
    if (typeof v !== 'number' || Number.isNaN(v)) return false;
    if (settings.min != null && v < settings.min) return false;
    if (settings.max != null && v > settings.max) return false;
    return true;
  }

  // Build HTML for a feature popup (customize the fields list as you like)
function getPopupHTML(feature) {
  const p = feature?.properties || {};
  const preferred = ['name', 'address', 'city', 'state', 'marketArea'];
  const keys = preferred.filter(k => k in p);
  const rest = Object.keys(p).filter(k => !keys.includes(k));
  const fields = keys.concat(rest).slice(0, 8); // cap to keep tidy

  const rows = fields.map(k => {
    const v = p[k];
    return `<tr><th style="text-align:left;padding:2px 6px;">${k}</th><td style="padding:2px 6px;">${v == null ? '' : String(v)}</td></tr>`;
  }).join('');

  return `
    <div style="min-width:200px;max-width:260px">
      <div style="font-weight:600;margin-bottom:6px">${p.name ?? 'Location'}</div>
      <table style="border-collapse:collapse;font:12px/1.3 system-ui">${rows}</table>
    </div>
  `;
}

// For non-cluster mode: circle markers + popups
function buildGeoJsonLayerAsCircles() {
  return L.geoJSON(geojsonRaw, {
    filter: passesFilter,
    pointToLayer: (feature, latlng) =>
      L.circleMarker(latlng, {
        radius: settings.radius,
        color: settings.stroke,
        weight: settings.weight,
        fill: true,
        fillColor: settings.fill,
        fillOpacity: settings.fillOpacity
      }),
    onEachFeature: (feature, layer) => {
      layer.bindPopup(getPopupHTML(feature));
      // Optional hover:
      // layer.on('mouseover', () => layer.openPopup());
      // layer.on('mouseout',  () => layer.closePopup());
    }
  });
}

// For cluster mode: real Markers (divIcon) + popups (MarkerCluster cannot cluster circleMarker)
function buildGeoJsonLayerAsMarkers() {
  return L.geoJSON(geojsonRaw, {
    filter: passesFilter,
    pointToLayer: (feature, latlng) => {
      const d = settings.radius * 2;
const html = `<div style="
  width:${d}px;height:${d}px;border-radius:50%;
  background:${settings.fill};opacity:${settings.fillOpacity};
  border:${settings.weight}px solid ${settings.stroke};
  box-sizing:border-box;
"></div>`;
const icon = L.divIcon({ html, className: 'dot-icon', iconSize: [d, d] }); // ✅ string HTML
      const marker = L.marker(latlng, { icon });
      marker.bindPopup(getPopupHTML(feature));
      // Optional hover:
      // marker.on('mouseover', () => marker.openPopup());
      // marker.on('mouseout',  () => marker.closePopup());
      return marker;
    }
  });
}
  function renderLayer() {
    if (layer) {
      map.removeLayer(layer);
      layer = null;
    }

    if (settings.cluster && typeof L.markerClusterGroup === 'function') {
      const tmp = buildGeoJsonLayerAsMarkers(); // build as Markers
      const cluster = L.markerClusterGroup({
        showCoverageOnHover: false,
        disableClusteringAtZoom: 14,
        chunkedLoading: true
      });
      tmp.eachLayer(l => cluster.addLayer(l));
      layer = cluster.addTo(map);
    } else {
      layer = buildGeoJsonLayerAsCircles().addTo(map);
    }

    try {
      const b = layer.getBounds?.();
      if (b && b.isValid()) map.fitBounds(b.pad(0.2));
    } catch (e) {
      console.warn('fitBounds failed:', e);
    }

    const count = (layer.getLayers && layer.getLayers().length)
               || (layer.getChildCount && layer.getChildCount())
               || 0;
    setBadge(`Features: ${count}`);
    console.log('Rendered features:', count);
  }

  // Initial render
  renderLayer();

  // ------------ WIRE UP CONTROLS ------------
  const radiusEl = $('ctl-radius');
  const radiusVal = $('ctl-radius-val');
  const fillOpEl = $('ctl-fillopacity');
  const fillOpVal = $('ctl-fillopacity-val');
  const strokeEl = $('ctl-stroke');
  const fillEl   = $('ctl-fill');

  const weightEl = $('ctl-weight');
  const weightVal= $('ctl-weight-val');
  const baseSel  = $('ctl-basemap');
  const clusterEl= $('ctl-cluster');

  // Basemap select -> setBase(name) is already defined above
  baseSel?.addEventListener('change', () => setBase(baseSel.value));

  function reRender() { renderLayer(); }

  radiusEl?.addEventListener('input', () => {
    settings.radius = +radiusEl.value;
    if (radiusVal) radiusVal.textContent = radiusEl.value;
    reRender();
  });

  fillOpEl?.addEventListener('input', () => {
    settings.fillOpacity = +fillOpEl.value;
    if (fillOpVal) fillOpVal.textContent = fillOpEl.value;
    reRender();
  });

  strokeEl?.addEventListener('input', () => {
    settings.stroke = strokeEl.value;
    reRender();
  });

  fillEl?.addEventListener('input', () => {
    settings.fill = fillEl.value;
    reRender();
  });

  weightEl?.addEventListener('input', () => {
    settings.weight = +weightEl.value;
    if (weightVal) weightVal.textContent = weightEl.value;
    reRender();
  });

  clusterEl?.addEventListener('change', () => {
    settings.cluster = !!clusterEl.checked;
    reRender();
  });

  // --------- Auto-detect numeric props for filtering ----------
  const filterBlock = $('filter-block');
  const propSel = $('ctl-prop');
  const minEl = $('ctl-min');
  const maxEl = $('ctl-max');
  const clearBtn = $('ctl-clear');

  function detectNumericProps(fc) {
    if (!fc || !Array.isArray(fc.features)) return [];
    const keys = new Map(); // key -> count numeric
    const sample = fc.features.slice(0, 50);
    for (const f of sample) {
      const props = f?.properties || {};
      for (const [k, v] of Object.entries(props)) {
        if (typeof v === 'number' && Number.isFinite(v)) {
          keys.set(k, (keys.get(k) || 0) + 1);
        }
      }
    }
    const threshold = Math.max(1, Math.floor(sample.length * 0.2));
    return [...keys.entries()]
      .filter(([, cnt]) => cnt >= threshold)
      .map(([k]) => k)
      .sort();
  }

  if (filterBlock && propSel && minEl && maxEl && clearBtn) {
    const numericProps = detectNumericProps(geojsonRaw);
    if (numericProps.length) {
      filterBlock.style.display = '';
      propSel.innerHTML = numericProps.map(k => `<option value="${k}">${k}</option>`).join('');
      settings.filterProp = propSel.value;

      propSel.addEventListener('change', () => { settings.filterProp = propSel.value || null; reRender(); });
      minEl.addEventListener('input', () => { settings.min = minEl.value === '' ? null : +minEl.value; reRender(); });
      maxEl.addEventListener('input', () => { settings.max = maxEl.value === '' ? null : +maxEl.value; reRender(); });
      clearBtn.addEventListener('click', () => {
        minEl.value = '';
        maxEl.value = '';
        settings.min = settings.max = null;
        reRender();
      });
    } else {
      filterBlock.style.display = 'none';
    }
  }

  // EXTRA DEBUG: count SVG circle paths (won't show when clustering)
  const svgCount = document.querySelectorAll('path.leaflet-interactive').length;
  console.log('SVG circle paths in DOM:', svgCount);
})();