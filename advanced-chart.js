(function() {
  const JURS = ['ACT', 'NSW', 'NT', 'QLD', 'SA', 'TAS', 'VIC', 'WA'];
  const METHODS = ['Police issued', 'Fixed camera', 'Mobile camera', 'Fixed or mobile camera', 'Unknown'];

  const advChartMethod = document.getElementById('advChartMethod');
  const advLinePlot = document.getElementById('advLinePlot');

  let advData = null; // Will store parsed data from total_fines_by_jurisdiction_year.csv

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

  // Load the advanced CSV (with detection method)
  d3.csv('data/total_fines_by_jurisdiction_year.csv').then(data => {
    // Parse and structure the data
    const structured = {};
    data.forEach(row => {
      const year = +row.YEAR;
      const method = row.DETECTION_METHOD;
      if (!year || !method) return;

      if (!structured[year]) structured[year] = {};
      if (!structured[year][method]) structured[year][method] = {};

      // Extract fines for each jurisdiction
      JURS.forEach(jur => {
        const key = findKeyFor(row, jur, ['sum(fines)', 'sum(', 'sum', 'fines']);
        const val = key && row[key] != null && row[key] !== '' ? +row[key] : 0;
        structured[year][method][jur] = val;
      });
    });

    advData = structured;
    renderAdvChart();
    console.log('Advanced chart data loaded:', advData);
  }).catch(err => {
    console.warn('Error loading advanced CSV:', err);
  });

  // Draw the line plot with detection method as the primary filter
  function renderAdvChart() {
    if (!advData) return;

    const selectedMethod = advChartMethod.value || '';

    // Build filtered data: show all jurisdictions for the selected detection method
    const filteredSeries = [];

    if (selectedMethod) {
      // Single method across all jurisdictions and years
      JURS.forEach(jur => {
        const series = [];
        for (let y = 2008; y <= 2024; y++) {
          if (advData[y] && advData[y][selectedMethod] && advData[y][selectedMethod][jur] != null) {
            series.push({ year: y, value: advData[y][selectedMethod][jur] });
          }
        }
        if (series.length > 0) {
          filteredSeries.push({ label: jur, values: series });
        }
      });
    } else {
      // If no method selected, show all methods as aggregates across all years
      METHODS.forEach(method => {
        const series = [];
        for (let y = 2008; y <= 2024; y++) {
          if (advData[y] && advData[y][method]) {
            let total = 0;
            JURS.forEach(jur => {
              if (advData[y][method][jur]) total += advData[y][method][jur];
            });
            if (total > 0) series.push({ year: y, value: total });
          }
        }
        if (series.length > 0) {
          filteredSeries.push({ label: method, values: series });
        }
      });
    }

    if (filteredSeries.length === 0) {
      advLinePlot.innerHTML = '<p class="text-muted text-center mt-5">No data available for selected filters.</p>';
      return;
    }

    drawLineChart(filteredSeries);
  }

  // D3 line chart render
  function drawLineChart(series) {
    advLinePlot.innerHTML = '';

    const width = advLinePlot.clientWidth || 800;
    const height = 400;
    const margin = { top: 20, right: 40, bottom: 50, left: 70 };
    const w = width - margin.left - margin.right;
    const h = height - margin.top - margin.bottom;

    const svg = d3.select(advLinePlot).append('svg').attr('width', width).attr('height', height);
    const g = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`);

    // Collect all years and determine domain
    const allYears = new Set();
    series.forEach(s => s.values.forEach(v => allYears.add(v.year)));
    const years = Array.from(allYears).sort((a, b) => a - b);

    const x = d3.scaleLinear().domain(d3.extent(years)).range([0, w]);
    const maxVal = d3.max(series, s => d3.max(s.values, d => d.value)) || 1;
    const y = d3.scaleLinear().domain([0, maxVal]).nice().range([h, 0]);

    // Axes with labels
    const xAxis = g.append('g').attr('transform', `translate(0,${h})`).call(d3.axisBottom(x).tickFormat(d3.format('d')));
    g.append('g').call(d3.axisLeft(y).ticks(6));

    // Axis labels
    svg.append('text')
      .attr('x', margin.left + w / 2)
      .attr('y', height - 5)
      .attr('text-anchor', 'middle')
      .attr('font-size', '12px')
      .attr('fill', getComputedStyle(document.documentElement).getPropertyValue('--text').trim() || '#08263a')
      .text('YEAR');

    svg.append('text')
      .attr('transform', 'rotate(-90)')
      .attr('x', -(margin.top + h / 2))
      .attr('y', 15)
      .attr('text-anchor', 'middle')
      .attr('font-size', '12px')
      .attr('fill', getComputedStyle(document.documentElement).getPropertyValue('--text').trim() || '#08263a')
      .text('VALUE');

    // Color scale for multiple series
    const color = d3.scaleOrdinal()
      .domain(series.map(s => s.label))
      .range(d3.schemeTableau10);

    // Line generator
    const line = d3.line().x(d => x(d.year)).y(d => y(d.value)).curve(d3.curveMonotoneX);

    // Draw lines and points
    series.forEach(s => {
      // Line
      g.append('path')
        .attr('d', line(s.values))
        .attr('fill', 'none')
        .attr('stroke', color(s.label))
        .attr('stroke-width', 2.5)
        .attr('stroke-linecap', 'round')
        .attr('stroke-linejoin', 'round');

      // Points
      g.selectAll(`.point-${s.label.replace(/\s/g, '-')}`)
        .data(s.values)
        .enter()
        .append('circle')
        .attr('cx', d => x(d.year))
        .attr('cy', d => y(d.value))
        .attr('r', 4)
        .attr('fill', color(s.label))
        .attr('stroke', '#fff')
        .attr('stroke-width', 1.5)
        .style('cursor', 'pointer')
        .on('mouseover', function(event, d) {
          showAdvTooltip(event, `${s.label}<br/>Year: ${d.year}<br/>Value: $${d.value.toLocaleString()}`);
          d3.select(this).attr('r', 6);
        })
        .on('mouseout', function() {
          hideAdvTooltip();
          d3.select(this).attr('r', 4);
        });
    });

    // Legend at bottom (horizontal layout like the screenshot)
    const legendY = height - 25;
    const legendItemWidth = Math.floor(width / series.length);
    series.forEach((s, i) => {
      const xPos = i * legendItemWidth + margin.left;
      svg.append('circle')
        .attr('cx', xPos + 5)
        .attr('cy', legendY)
        .attr('r', 4)
        .attr('fill', color(s.label));
      svg.append('text')
        .attr('x', xPos + 15)
        .attr('y', legendY + 4)
        .attr('font-size', '12px')
        .attr('fill', getComputedStyle(document.documentElement).getPropertyValue('--text').trim() || '#08263a')
        .text(s.label);
    });
  }

  // Small floating tooltip
  let advTooltipEl = null;
  function showAdvTooltip(event, html) {
    if (!advTooltipEl) {
      advTooltipEl = document.createElement('div');
      advTooltipEl.style.position = 'absolute';
      advTooltipEl.style.pointerEvents = 'none';
      advTooltipEl.style.background = 'rgba(255,255,255,0.95)';
      advTooltipEl.style.border = '1px solid #ccc';
      advTooltipEl.style.padding = '6px 8px';
      advTooltipEl.style.borderRadius = '4px';
      advTooltipEl.style.fontSize = '12px';
      advTooltipEl.style.color = getComputedStyle(document.documentElement).getPropertyValue('--text').trim() || '#08263a';
      advTooltipEl.style.zIndex = '1000';
      document.body.appendChild(advTooltipEl);
    }
    advTooltipEl.innerHTML = html;
    advTooltipEl.style.left = (event.pageX + 10) + 'px';
    advTooltipEl.style.top = (event.pageY + 10) + 'px';
    advTooltipEl.style.display = 'block';
  }
  function hideAdvTooltip() {
    if (advTooltipEl) advTooltipEl.style.display = 'none';
  }

  // Wire controls
  if (advChartMethod) advChartMethod.addEventListener('change', renderAdvChart);
})();
