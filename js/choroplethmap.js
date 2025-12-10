// Data containers for fines data
let finesByJurisdiction = null;
let totalFinesByYear = null;
let finesByJurisdictionDetailed = null;

// Load CSV data using D3.js
Promise.all([
  d3.csv('data/2008-2024 map.csv'), // Total fines data by year and jurisdiction
  d3.csv('data/total_fines_by_jurisdiction_year map.csv') // Detailed fines by jurisdiction
]).then(([totalFinesData, jurisdictionData]) => {
  const byJur = {};
  const byJurDetailed = {};

  // Helper function to find relevant columns in the data
  function findKeyFor(row, jur, tokenList) {
    const keys = Object.keys(row);
    const jurLower = jur.toLowerCase();
    for (const k of keys) {
      const kl = k.toLowerCase();
      if (!kl.includes(jurLower)) continue;
      for (const t of tokenList) if (kl.includes(t)) return k;
    }
    return null;
  }

  // Process jurisdiction data for fines
  jurisdictionData.forEach(row => {
    const year = +row.YEAR;
    const totals = {};
    const detailed = {};
    ['ACT', 'NSW', 'NT', 'QLD', 'SA', 'TAS', 'VIC', 'WA'].forEach(jur => {
      let totalKey = findKeyFor(row, jur, ['sum(fines)', 'sum(', 'sum', 'fines']);
      const totalVal = totalKey && row[totalKey] != null && row[totalKey] !== '' ? +row[totalKey] : null;

      totals[jur] = totalVal != null ? totalVal : null;
      detailed[jur] = { total: totalVal };
    });

    byJur[year] = totals;
    byJurDetailed[year] = detailed;
  });

  // Process total fines data by year
  const totals = {};
  totalFinesData.forEach(row => {
    const year = +row.YEAR;
    totals[year] = +row['Sum(FINES)'];
  });

  finesByJurisdiction = byJur;
  totalFinesByYear = totals;
  finesByJurisdictionDetailed = byJurDetailed;

  // Expose data globally for other scripts
  window.finesByJurisdiction = byJur;
  window.totalFinesByYear = totals;
  window.finesByJurisdictionDetailed = byJurDetailed;

  // Trigger UI update
  const yearRangeEl = document.getElementById('yearRange');
  yearRangeEl.dispatchEvent(new Event('input'));
  
  // Update key statistics if available
  if (window.updateKeyStats) {
    const currentYear = yearRangeEl ? parseInt(yearRangeEl.value) : 2024;
    window.updateKeyStats(currentYear);
  }
}).catch(err => {
  console.warn('Error loading CSV data:', err);
});

// --- Map and Year Filter Logic ---
(function() {
  const yearRange = document.getElementById('yearRange');
  const yearDisplay = document.getElementById('yearDisplay');
  const mapContainer = document.getElementById('mapContainer');
  let selectedJur = 'NSW';

  const mapWidth = 750;
  const mapHeight = 380;

  const svg = d3.select(mapContainer).append('svg')
    .attr('width', mapWidth)
    .attr('height', mapHeight)
    .attr('viewBox', `0 0 ${mapWidth} ${mapHeight}`)
    .style('display', 'block');

  const statesGroup = svg.append('g').attr('class', 'states');

  // Zoom and pan functionality
  const zoom = d3.zoom()
    .scaleExtent([1, 8])
    .on('zoom', function(event) {
      statesGroup.attr('transform', event.transform);
    });

  svg.call(zoom);

  // Load GeoJSON for Australian states with a remote fallback
  const GEOJSON_LOCAL = 'data/australia_states.geojson';
  const GEOJSON_REMOTE = 'https://raw.githubusercontent.com/rowanhogan/australian-states/master/states.geojson';

  // Theme manager: exposes window.APP_THEME and applies CSS variables
  const THEMES = {
    default: {
      mapZero: '#e9f2fb',
      mapMax: '#2b6cb0',
      palette: ['#2b6cb0', '#4c78a8', '#ff7f0e', '#2ca02c', '#9467bd', '#d62728', '#8c564b', '#e377c2'],
      accent: '#0d6efd'
    },
    sunset: {
      mapZero: '#fff3ec',
      mapMax: '#ff7f50',
      palette: ['#ff7f50', '#ffbb78', '#98df8a', '#c49c94', '#f7b6d2', '#c7c7c7'],
      accent: '#ff7f50'
    },
    forest: {
      mapZero: '#eef8ef',
      mapMax: '#1f7a1f',
      palette: ['#2ca02c', '#98df8a', '#1f7a1f', '#8c564b', '#7f7f7f'],
      accent: '#2ca02c'
    }
  };

  function applyTheme(key) {
    const sel = document.getElementById('themeSelect');
    const darkToggle = document.getElementById('darkToggle');
    const customZero = document.getElementById('customMapZero');
    const customMax = document.getElementById('customMapMax');

    let theme = THEMES[key] || THEMES.default;
    if (key === 'custom' && customZero && customMax) {
      theme = { ...THEMES.default, mapZero: customZero.value, mapMax: customMax.value };
    }

    // Apply CSS variables
    const root = document.documentElement;
    root.style.setProperty('--map-zero', theme.mapZero);
    root.style.setProperty('--map-max', theme.mapMax);
    root.style.setProperty('--accent', theme.accent || theme.palette[0]);

    // Dark mode
    if (darkToggle && darkToggle.checked) root.classList.add('theme-dark'); else root.classList.remove('theme-dark');

    // Expose APP_THEME for charts to consume
    window.APP_THEME = {
      palette: theme.palette,
      accent: theme.accent || theme.palette[0],
      mapZero: theme.mapZero,
      mapMax: theme.mapMax
    };

    // re-render map and charts (if controls exist)
    if (yearRange) yearRange.dispatchEvent(new Event('input'));
    const chartYear = document.getElementById('chartYearRange');
    if (chartYear) chartYear.dispatchEvent(new Event('input'));
  }

  function getMapColorScale(maxV) {
    const root = getComputedStyle(document.documentElement);
    const z = root.getPropertyValue('--map-zero').trim() || '#e9f2fb';
    const m = root.getPropertyValue('--map-max').trim() || '#2b6cb0';
    const interp = t => d3.interpolateRgb(z, m)(t);
    return d3.scaleSequential(interp).domain([0, maxV]);
  }

  // Wire theme controls (if present)
  document.addEventListener('DOMContentLoaded', () => {
    const sel = document.getElementById('themeSelect');
    const darkToggle = document.getElementById('darkToggle');
    const customBox = document.getElementById('customThemeControls');
    const customZero = document.getElementById('customMapZero');
    const customMax = document.getElementById('customMapMax');

    if (sel) sel.addEventListener('change', (e) => {
      if (e.target.value === 'custom' && customBox) customBox.classList.remove('d-none'); else if (customBox) customBox.classList.add('d-none');
      applyTheme(e.target.value);
    });
    if (darkToggle) darkToggle.addEventListener('change', () => applyTheme(sel ? sel.value : 'default'));
    if (customZero) customZero.addEventListener('input', () => applyTheme('custom'));
    if (customMax) customMax.addEventListener('input', () => applyTheme('custom'));

    // apply initial theme
    applyTheme((document.getElementById('themeSelect') && document.getElementById('themeSelect').value) || 'default');
  });

  // If the DOM is already ready (script loaded late), ensure theme is applied immediately
  if (document.readyState === 'complete' || document.readyState === 'interactive') {
    const selNow = document.getElementById('themeSelect');
    applyTheme((selNow && selNow.value) || 'default');
  }

  function getFeatureCode(f) {
    // Preferred property orders: CODE (legacy), STATE_NAME -> abbreviation, STATE_CODE
    const nameToAbbrev = {
      'New South Wales': 'NSW',
      'Victoria': 'VIC',
      'Queensland': 'QLD',
      'South Australia': 'SA',
      'Western Australia': 'WA',
      'Tasmania': 'TAS',
      'Northern Territory': 'NT',
      'Australian Capital Territory': 'ACT',
      'ACT': 'ACT'
    };

    if (!f || !f.properties) return null;
    const p = f.properties;
    if (p.CODE) return p.CODE;
    if (p.STATE_NAME && nameToAbbrev[p.STATE_NAME]) return nameToAbbrev[p.STATE_NAME];
    if (p.state && nameToAbbrev[p.state]) return nameToAbbrev[p.state];
    if (p.NAME && nameToAbbrev[p.NAME]) return nameToAbbrev[p.NAME];
    // fallback: try STATE_CODE (numeric) -> map approximate by STATE_NAME if available
    if (p.STATE_CODE && p.STATE_NAME && nameToAbbrev[p.STATE_NAME]) return nameToAbbrev[p.STATE_NAME];
    return null;
  }

  function renderChoroplethFromGeo(geoData) {
    function renderChoropleth(year) {
      const valueMap = finesByJurisdiction[year] || {};
      const features = geoData.features.map(f => {
        const code = getFeatureCode(f);
        const val = (code && valueMap && valueMap[code] != null) ? valueMap[code] : 0;
        return { feature: f, code: code || (f.id || f.properties && (f.properties.STATE_CODE || f.properties.CODE)), value: val };
      });

      const maxV = d3.max(features, d => d.value) || 1;
      const color = getMapColorScale(maxV);

      const proj = d3.geoMercator();
      // Fit the projection tightly inside the SVG container with small padding
      try {
        proj.fitExtent([[8, 8], [mapWidth - 8, mapHeight - 8]], { type: 'FeatureCollection', features: features.map(d => d.feature) });
      } catch (e) {
        // fallback center/scale if fitExtent fails
        proj.center([133, -25]).scale(450).translate([mapWidth / 2, mapHeight / 2]);
      }

      const path = d3.geoPath().projection(proj);

      const paths = statesGroup.selectAll('path.state').data(features, d => d.code);
      paths.exit().remove();

      const enter = paths.enter().append('path').attr('class', 'state')
        .attr('d', d => path(d.feature))
        .attr('stroke', '#000')
        .attr('stroke-width', 0.8)
        .attr('fill', d => color(d.value))
        .attr('pointer-events', 'all');

      enter.merge(paths)
        .transition().duration(350)
        .attr('d', d => path(d.feature))
        .attr('fill', d => color(d.value));

      // Labels
      const labelData = features.map(f => {
        const centroid = path.centroid(f.feature);
        return {
          code: f.code,
          value: f.value,
          centroid: centroid,
          name: f.feature.properties && (f.feature.properties.STATE_NAME || f.feature.properties.name || f.feature.properties.NAME)
        };
      });

      const labels = statesGroup.selectAll('text.state-label').data(labelData, d => d.code);
      const labelFill = getComputedStyle(document.documentElement).getPropertyValue('--text').trim() || '#08263a';
      const enterLbl = labels.enter().append('text').attr('class', 'state-label')
        .attr('text-anchor', 'middle')
        .attr('font-size', 12)
        .attr('fill', labelFill)
        .attr('font-weight', 600)
        .style('pointer-events', 'none')
        .text(d => d.name);

      enterLbl.merge(labels)
        .attr('x', d => d.centroid[0])
        .attr('y', d => d.centroid[1])
        .style('pointer-events', 'none');

      labels.exit().remove();
    }

    // Event listener for year range input
    yearRange.addEventListener('input', function () {
      const year = Number(yearRange.value);
      if (yearDisplay) yearDisplay.textContent = String(year);
      updateDisplay(year); // Trigger update for the selected year
      
      // Update key statistics if the function is available
      if (window.updateKeyStats) {
        window.updateKeyStats(year);
      }
    });

    // Update the map and fines data for the selected year
    function updateDisplay(year) {
      if (!finesByJurisdiction) {
        console.log('Waiting for CSV data before rendering map/chart.');
        return;
      }

      const selectedJur = 'NSW'; // For now, hardcoded as NSW; can be dynamic with jurisdiction selection

      // Get the total fines for the selected year and jurisdiction
      const total = finesByJurisdiction && finesByJurisdiction[year] && finesByJurisdiction[year][selectedJur] != null
        ? finesByJurisdiction[year][selectedJur]
        : 0;

      // Display the total fines
      const totalFinesEl = document.getElementById('totalFines');
      if (totalFinesEl) totalFinesEl.textContent = total.toLocaleString();

      // Call render function for choropleth map
      if (geoData) {
        renderChoropleth(year);
      } else {
        renderChoroplethShapes(year, selectedJur);
      }
    }

    // Initial display
    updateDisplay(2024); // Set the initial year to 2024
  }

  // Try local then remote GeoJSON
  d3.json(GEOJSON_LOCAL).then(geoData => {
    renderChoroplethFromGeo(geoData);
  }).catch(err => {
    console.warn('Local GeoJSON failed, trying remote source:', err);
    d3.json(GEOJSON_REMOTE).then(geoData => {
      console.log('Loaded remote GeoJSON fallback, feature count:', geoData.features.length);
      renderChoroplethFromGeo(geoData);
    }).catch(err2 => {
      console.warn('Remote GeoJSON also failed:', err2);
      // Fallback to shapes (if available)
      if (typeof renderChoroplethShapes === 'function') {
        try { renderChoroplethShapes(2024, 'NSW'); } catch (e) { console.warn('Fallback shapes render failed:', e); }
      } else {
        console.warn('No fallback renderer available for the map.');
      }
    });
  });

  function renderChoroplethFromGeo(geoData) {
    let currentYear = 2024;

    // Create a tooltip div if it doesn't exist
    let tooltip = d3.select('body').select('#jur-tooltip');
    if (tooltip.empty()) {
      const rootVars = getComputedStyle(document.documentElement);
      const tipBg = rootVars.getPropertyValue('--card').trim() || 'rgba(255,255,255,0.95)';
      const tipColor = rootVars.getPropertyValue('--text').trim() || '#08263a';
      const tipBorder = rootVars.getPropertyValue('--muted').trim() || '#ccc';
      tooltip = d3.select('body').append('div')
        .attr('id', 'jur-tooltip')
        .style('position', 'absolute')
        .style('pointer-events', 'none')
        .style('background', tipBg)
        .style('border', `1px solid ${tipBorder}`)
        .style('padding', '6px 8px')
        .style('border-radius', '4px')
        .style('box-shadow', '0 2px 6px rgba(0,0,0,0.15)')
        .style('font-size', '12px')
        .style('color', tipColor)
        .style('opacity', 0);
    }

    function renderChoropleth(year) {
      currentYear = year;
      const valueMap = finesByJurisdiction[year] || {};
      const features = geoData.features.map(f => {
        const code = getFeatureCode(f);
        const val = (code && valueMap && valueMap[code] != null) ? valueMap[code] : 0;
        const name = f.properties && (f.properties.STATE_NAME || f.properties.name || f.properties.NAME) || code;
        return { feature: f, code: code || (f.id || (f.properties && (f.properties.STATE_CODE || f.properties.CODE))), value: val, name };
      });

      const maxV = d3.max(features, d => d.value) || 1;
      const color = getMapColorScale(maxV);

      const proj = d3.geoMercator();
      // Fit the projection tightly inside the SVG container with small padding
      try {
        proj.fitExtent([[8, 8], [mapWidth - 8, mapHeight - 8]], { type: 'FeatureCollection', features: features.map(d => d.feature) });
      } catch (e) {
        proj.center([133, -25]).scale(450).translate([mapWidth / 2, mapHeight / 2]);
      }

      const path = d3.geoPath().projection(proj);

      const paths = statesGroup.selectAll('path.state').data(features, d => d.code);
      paths.exit().remove();

      const enter = paths.enter().append('path').attr('class', 'state')
        .attr('d', d => path(d.feature))
        .attr('stroke', '#000')
        .attr('stroke-width', 0.8)
        .attr('fill', d => color(d.value));

      const merged = enter.merge(paths);

      merged.transition().duration(350)
        .attr('d', d => path(d.feature))
        .attr('fill', d => color(d.value));

      // Make it clear features are interactive
      merged.style('cursor', 'pointer');

      // Attach hover and click handlers
      merged.on('mouseover', function(event, d) {
        d3.select(this).raise().attr('stroke-width', 1.6);
        tooltip.style('opacity', 1)
          .html(`<strong>${d.name || d.code}</strong><br/>Year: ${currentYear}<br/>Total fines: ${(d.value != null) ? d.value.toLocaleString() : 'N/A'}`)
          .style('left', (event.pageX + 10) + 'px')
          .style('top', (event.pageY + 10) + 'px');
      }).on('mousemove', function(event, d) {
        tooltip.style('left', (event.pageX + 10) + 'px').style('top', (event.pageY + 10) + 'px');
      }).on('mouseout', function(event, d) {
        d3.select(this).attr('stroke-width', 0.8);
        tooltip.style('opacity', 0);
      }).on('click', function(event, d) {
        // If the clicked feature is visually very small, zoom & center it for easier inspection
        try {
          const feature = d.feature;
          const bounds = path.bounds(feature); // [[x0,y0],[x1,y1]] in pixels
          const bboxW = Math.abs(bounds[1][0] - bounds[0][0]);
          const bboxH = Math.abs(bounds[1][1] - bounds[0][1]);
          const maxDim = Math.max(bboxW, bboxH);
          const SMALL_PX_THRESHOLD = 60; // if feature's max dimension is smaller than this, treat as small

          if (maxDim > 0 && maxDim < SMALL_PX_THRESHOLD) {
            const padding = 40;
            // compute a scale that will make the feature fill a good portion of the view
            const kx = (mapWidth - padding) / (bboxW || 1);
            const ky = (mapHeight - padding) / (bboxH || 1);
            let k = Math.min(kx, ky);
            // clamp to zoom's allowed range
            k = Math.max(1, Math.min(k, 8));

            const centroid = path.centroid(feature);
            const tx = mapWidth / 2 - centroid[0] * k;
            const ty = mapHeight / 2 - centroid[1] * k;

            svg.transition().duration(700).call(zoom.transform, d3.zoomIdentity.translate(tx, ty).scale(k));
          }
        } catch (e) {
          // If anything fails, ignore the zoom and continue to show details
          console.warn('Zoom-on-click failed:', e);
        }

        // Show details (same as before)
        const code = d.code;
        const year = currentYear;
        const total = finesByJurisdiction && finesByJurisdiction[year] && finesByJurisdiction[year][code] != null ? finesByJurisdiction[year][code] : null;
        const details = finesByJurisdictionDetailed && finesByJurisdictionDetailed[year] && finesByJurisdictionDetailed[year][code] ? finesByJurisdictionDetailed[year][code] : null;
        const name = d.name || (d.feature && (d.feature.properties && (d.feature.properties.STATE_NAME || d.feature.properties.name || d.feature.properties.NAME))) || code;
        const msgLines = [];
        msgLines.push(`Jurisdiction: ${name}`);
        msgLines.push(`Year: ${year}`);
        msgLines.push(`Total fines: ${total != null ? total.toLocaleString() : 'N/A'}`);
        alert(msgLines.join('\n\n'));
      });

      // Labels
      const labelData = features.map(f => {
        const centroid = path.centroid(f.feature);
        return {
          code: f.code,
          value: f.value,
          centroid: centroid,
          name: f.name
        };
      });

      const labels = statesGroup.selectAll('text.state-label').data(labelData, d => d.code);
      const labelFill2 = getComputedStyle(document.documentElement).getPropertyValue('--text').trim() || '#08263a';
      const enterLbl = labels.enter().append('text').attr('class', 'state-label')
        .attr('text-anchor', 'middle')
        .attr('font-size', 12)
        .attr('fill', labelFill2)
        .attr('font-weight', 600)
        .text(d => d.name);

      enterLbl.merge(labels)
        .attr('x', d => d.centroid[0])
        .attr('y', d => d.centroid[1]);

      labels.exit().remove();
    }

    // Event listener for year range input
    yearRange.addEventListener('input', function () {
      const year = Number(yearRange.value);
      if (yearDisplay) yearDisplay.textContent = String(year);
      updateDisplay(year); // Trigger update for the selected year
      
      // Update key statistics if the function is available
      if (window.updateKeyStats) {
        window.updateKeyStats(year);
      }
    });

    // Update the map and fines data for the selected year
    function updateDisplay(year) {
      if (!finesByJurisdiction) {
        console.log('Waiting for CSV data before rendering map/chart.');
        return;
      }

      // Update total panel
      const selectedJurLocal = 'NSW';
      const total = finesByJurisdiction && finesByJurisdiction[year] && finesByJurisdiction[year][selectedJurLocal] != null
        ? finesByJurisdiction[year][selectedJurLocal]
        : 0;
      const totalFinesEl = document.getElementById('totalFines');
      if (totalFinesEl) totalFinesEl.textContent = total.toLocaleString();

      renderChoropleth(year);
    }

    // Initial display
    updateDisplay(2024); // Set the initial year to 2024
  }

})();
