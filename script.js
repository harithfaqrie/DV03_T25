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

  // Load GeoJSON for Australian states
  d3.json('data/australia_states.geojson').then(geoData => {
    function renderChoropleth(year) {
      const valueMap = finesByJurisdiction[year];
      const features = geoData.features.map(f => {
        const code = f.properties.CODE;
        const val = valueMap && valueMap[code] != null ? valueMap[code] : 0;
        return { feature: f, code: code, value: val };
      });

      const maxV = d3.max(features, d => d.value) || 1;
      const color = d3.scaleSequential(d3.interpolateBlues).domain([0, maxV]);

      const proj = d3.geoMercator()
        .center([133, -28]) // center the map over Australia
        .scale(500) // adjust scale to fit your container size
        .translate([mapWidth / 2, mapHeight / 2]); // center the projection in the SVG container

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

      // Add tags for jurisdiction names
      const labelData = features.map(f => {
        const centroid = path.centroid(f.feature);
        return {
          code: f.code,
          value: f.value,
          centroid: centroid,
          name: f.feature.properties.STATE_NAME || f.feature.properties.name // Name from GeoJSON
        };
      });

      // Add or update labels for the jurisdictions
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
  }).catch(err => {
    console.warn('Error loading GeoJSON:', err);
  });
})();
