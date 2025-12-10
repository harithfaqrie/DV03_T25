(function() {
  const JURS = ['ACT', 'NSW', 'NT', 'QLD', 'SA', 'TAS', 'VIC', 'WA'];
  const METHODS = ['Police issued', 'Fixed camera', 'Mobile camera', 'Fixed or mobile camera', 'Unknown'];

  const advChartMethod = document.getElementById('advChartMethod');
  const advLinePlot = document.getElementById('advLinePlot');

  let advData = null; // Will store parsed data from total_fines_by_jurisdiction_year.csv
  let hiddenSeries = new Set(); // Track which series are hidden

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

    // Single method across all jurisdictions and years
    const method = selectedMethod || 'Police issued'; // Default to first method if none selected
    
    JURS.forEach(jur => {
      const series = [];
      for (let y = 2008; y <= 2024; y++) {
        if (advData[y] && advData[y][method] && advData[y][method][jur] != null) {
          series.push({ year: y, value: advData[y][method][jur] });
        }
      }
      if (series.length > 0) {
        filteredSeries.push({ label: jur, values: series });
      }
    });

    if (filteredSeries.length === 0) {
      advLinePlot.innerHTML = '<p class="text-muted text-center mt-5">No data available for selected detection method.</p>';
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
      const isHidden = hiddenSeries.has(s.label);
      const lineOpacity = isHidden ? 0.1 : 1;
      const pointOpacity = isHidden ? 0.1 : 1;
      
      // Line
      const path = g.append('path')
        .attr('class', `line-${s.label.replace(/\s/g, '-')}`)
        .attr('d', line(s.values))
        .attr('fill', 'none')
        .attr('stroke', color(s.label))
        .attr('stroke-width', 2.5)
        .attr('stroke-linecap', 'round')
        .attr('stroke-linejoin', 'round')
        .attr('opacity', lineOpacity);

      // Points
      g.selectAll(`.point-${s.label.replace(/\s/g, '-')}`)
        .data(s.values)
        .enter()
        .append('circle')
        .attr('class', `point-${s.label.replace(/\s/g, '-')}`)
        .attr('cx', d => x(d.year))
        .attr('cy', d => y(d.value))
        .attr('r', 4)
        .attr('fill', color(s.label))
        .attr('stroke', '#fff')
        .attr('stroke-width', 1.5)
        .attr('opacity', pointOpacity)
        .style('cursor', 'pointer')
        .on('mouseover', function(event, d) {
          showAdvTooltip(event, `${s.label}<br/>Year: ${d.year}<br/>Value: ${d.value.toLocaleString()}`);
          d3.select(this).attr('r', 6);
        })
        .on('mouseout', function() {
          hideAdvTooltip();
          d3.select(this).attr('r', 4);
        })
        .on('click', function(event, d) {
          // Show detailed info on click
          alert(`${s.label} - ${d.year}\nFines: ${d.value.toLocaleString()}`);
        });
    });

    // Add crosshair on hover
    const crosshairLine = g.append('line')
      .attr('class', 'crosshair')
      .attr('y1', 0)
      .attr('y2', h)
      .attr('stroke', '#999')
      .attr('stroke-width', 1)
      .attr('stroke-dasharray', '5,5')
      .style('opacity', 0)
      .style('pointer-events', 'none');

    // Add invisible overlay for crosshair interaction (but allow clicks through)
    const overlay = svg.append('rect')
      .attr('width', w)
      .attr('height', h)
      .attr('transform', `translate(${margin.left},${margin.top})`)
      .attr('fill', 'none')
      .attr('pointer-events', 'none')
      .on('mousemove', function(event) {
        const [mouseX] = d3.pointer(event, this);
        crosshairLine
          .attr('x1', mouseX)
          .attr('x2', mouseX)
          .style('opacity', 1);
      })
      .on('mouseout', function() {
        crosshairLine.style('opacity', 0);
      });
      
    // Enable mouse tracking on the main SVG instead
    svg.on('mousemove', function(event) {
      const [mouseX] = d3.pointer(event, g.node());
      crosshairLine
        .attr('x1', mouseX - margin.left)
        .attr('x2', mouseX - margin.left)
        .style('opacity', 1);
    }).on('mouseout', function() {
      crosshairLine.style('opacity', 0);
    });

    // Vertical legend at top-right with click interaction
    const legendGroup = svg.append('g')
      .attr('class', 'legend')
      .attr('transform', `translate(${width - margin.right - 120},${margin.top})`);

    series.forEach((s, i) => {
      const legendItem = legendGroup.append('g')
        .attr('class', 'legend-item')
        .attr('transform', `translate(0, ${i * 22})`)
        .style('cursor', 'pointer')
        .on('click', function() {
          // Toggle visibility
          if (hiddenSeries.has(s.label)) {
            hiddenSeries.delete(s.label);
          } else {
            hiddenSeries.add(s.label);
          }
          renderAdvChart();
        })
        .on('mouseover', function() {
          d3.select(this).select('text').attr('font-weight', 'bold');
          // Highlight corresponding line
          g.selectAll(`.line-${s.label.replace(/\s/g, '-')}`)
            .attr('stroke-width', 4);
        })
        .on('mouseout', function() {
          d3.select(this).select('text').attr('font-weight', 'normal');
          // Reset line width
          g.selectAll(`.line-${s.label.replace(/\s/g, '-')}`)
            .attr('stroke-width', 2.5);
        });

      const isHidden = hiddenSeries.has(s.label);
      
      legendItem.append('circle')
        .attr('cx', 0)
        .attr('cy', 0)
        .attr('r', 6)
        .attr('fill', isHidden ? '#ddd' : color(s.label))
        .attr('stroke', isHidden ? '#999' : 'none')
        .attr('stroke-width', 1);
        
      legendItem.append('text')
        .attr('x', 16)
        .attr('y', 4)
        .attr('font-size', '13px')
        .attr('fill', getComputedStyle(document.documentElement).getPropertyValue('--text').trim() || '#08263a')
        .style('text-decoration', isHidden ? 'line-through' : 'none')
        .style('opacity', isHidden ? 0.5 : 1)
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
  
  // Wire Reset All button
  const resetAllBtn = document.getElementById('resetAllBtn');
  if (resetAllBtn) {
    resetAllBtn.addEventListener('click', function() {
      hiddenSeries.clear();
      // Reset detection method dropdown to "All Methods"
      if (advChartMethod) {
        advChartMethod.value = '';
      }
      renderAdvChart();
    });
  }
})();
