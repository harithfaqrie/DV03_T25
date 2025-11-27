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

  // Trigger UI update
  const yearRangeEl = document.getElementById('yearRange');
  yearRangeEl.dispatchEvent(new Event('input'));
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
      const color = d3.scaleSequential(d3.interpolateBlues).domain([0, maxV]);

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
        .attr('fill', d => color(d.value));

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
      const enterLbl = labels.enter().append('text').attr('class', 'state-label')
        .attr('text-anchor', 'middle')
        .attr('font-size', 12)
        .attr('fill', '#08263a')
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
})();
