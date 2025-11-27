(function() {
  const JURS = ['ACT', 'NSW', 'NT', 'QLD', 'SA', 'TAS', 'VIC', 'WA'];
  const jurCheckboxes = document.getElementById('jurCheckboxes');
  const chartYearRange = document.getElementById('chartYearRange');
  const chartYearDisplay = document.getElementById('chartYearDisplay');

  // Declare global variables to store the CSV data
  let finesByJurisdiction = null;
  let totalFinesByYear = null;
  let finesByJurisdictionDetailed = null;

  // Create checkboxes for jurisdictions
  JURS.forEach(j => {
    const id = 'chk_' + j;
    const wrapper = document.createElement('div');
    wrapper.className = 'form-check';
    wrapper.style.minWidth = '70px';
    const input = document.createElement('input');
    input.className = 'form-check-input';
    input.type = 'checkbox';
    input.id = id;
    input.checked = (j === 'NSW');
    const label = document.createElement('label');
    label.className = 'form-check-label small';
    label.htmlFor = id;
    label.textContent = j;
    wrapper.appendChild(input);
    wrapper.appendChild(label);
    jurCheckboxes.appendChild(wrapper);
  });

  // D3 chart areas
  const lineEl = document.getElementById('lineChart');
  const barEl = document.getElementById('barChart');
  const pieEl = document.getElementById('pieChart');

  // Function to wait for data to be available
  function waitForData(cb) {
    if (finesByJurisdiction && totalFinesByYear && finesByJurisdictionDetailed) {
      cb();
    } else {
      setTimeout(() => waitForData(cb), 150);
    }
  }

  // Get selected jurisdictions from checkboxes
  function getSelectedJurs() {
    return JURS.filter(j => document.getElementById('chk_' + j).checked);
  }

  // Get the list of years from the fines data
  function yearsArray() {
    if (!finesByJurisdiction) return [];
    return Object.keys(finesByJurisdiction).map(y => +y).sort((a, b) => a - b);
  }

  // Load the CSV data using D3.js
  Promise.all([
    d3.csv('data/2008-2024 map.csv'), // Total fines data by year and jurisdiction
    d3.csv('data/total_fines_by_jurisdiction_year map.csv') // Detailed fines by jurisdiction
  ]).then(([totalFinesData, jurisdictionData]) => {
    // Process the fines data
    const byJur = {};
    const byJurDetailed = {};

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

  // Draw line chart
  function drawLineChart() {
    const sel = getSelectedJurs();
    const years = yearsArray();
    if (!years.length) return;

    // Prepare series
    const series = sel.map(j => ({
      jur: j,
      values: years.map(y => ({
        year: y,
        value: finesByJurisdiction[y] && finesByJurisdiction[y][j] != null ? finesByJurisdiction[y][j] : 0
      }))
    }));

    // Clear previous chart
    lineEl.innerHTML = '';
    const width = lineEl.clientWidth || 320;
    const height = 200;
    const margin = { top: 10, right: 10, bottom: 26, left: 36 };
    const svg = d3.select(lineEl).append('svg').attr('width', width).attr('height', height);
    const g = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`);
    const w = width - margin.left - margin.right;
    const h = height - margin.top - margin.bottom;

    const x = d3.scaleLinear().domain(d3.extent(years)).range([0, w]);
    const y = d3.scaleLinear().domain([0, d3.max(series, s => d3.max(s.values, d => d.value)) || 1]).nice().range([h, 0]);

    const xAxis = d3.axisBottom(x).ticks(Math.min(years.length, 6)).tickFormat(d3.format('d'));
    const yAxis = d3.axisLeft(y).ticks(4);

    g.append('g').attr('transform', `translate(0,${h})`).call(xAxis);
    g.append('g').call(yAxis);

    const line = d3.line().x(d => x(d.year)).y(d => y(d.value)).curve(d3.curveMonotoneX);

    const palette = (window.APP_THEME && window.APP_THEME.palette) ? window.APP_THEME.palette : d3.schemeTableau10;
    const color = d3.scaleOrdinal().domain(JURS).range(palette);

    const seriesG = g.selectAll('.series').data(series).enter().append('g').attr('class', 'series');

    seriesG.append('path').attr('d', d => line(d.values)).attr('fill', 'none').attr('stroke', d => color(d.jur)).attr('stroke-width', 2);

    // Points and hover
    seriesG.selectAll('circle').data(d => d.values).enter().append('circle')
      .attr('cx', d => x(d.year)).attr('cy', d => y(d.value)).attr('r', 3).attr('fill', function (d, i) { return color(this.parentNode.__data__.jur); })
      .on('mouseover', function (event, d) {
        const jur = this.parentNode.__data__.jur;
        const tip = `${jur} — ${d.year}: $${(d.value != null) ? d.value.toLocaleString() : 'N/A'}`;
        showMiniTooltip(event, tip);
      }).on('mouseout', hideMiniTooltip)
      .on('click', function (event, d) {
        // Zoom: simple zoom by setting x domain to +/-2 years around clicked point
        const low = Math.max(years[0], d.year - 2);
        const high = Math.min(years[years.length - 1], d.year + 2);
        x.domain([low, high]);
        g.select('g').call(xAxis);
        g.selectAll('path').attr('d', function (s) { return line(s.values); });
      });

    // Legend
    const legend = svg.append('g').attr('transform', `translate(${margin.left},${height - 6})`);
    series.forEach((s, i) => {
      legend.append('text').attr('x', i * 60).attr('y', 0).attr('font-size', 10).text(s.jur).attr('fill', color(s.jur));
    });
  }

  // Draw Bar Chart
  function drawBarChart(year) {
    const data = JURS.map(j => ({ jur: j, value: finesByJurisdiction[year] && finesByJurisdiction[year][j] != null ? finesByJurisdiction[year][j] : 0 }));
    barEl.innerHTML = '';
    const width = barEl.clientWidth || 320;
    const height = 160;
    const margin = { top: 6, right: 6, bottom: 28, left: 36 };
    const svg = d3.select(barEl).append('svg').attr('width', width).attr('height', height);
    const g = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`);
    const w = width - margin.left - margin.right;
    const h = height - margin.top - margin.bottom;

    const x = d3.scaleBand().domain(data.map(d => d.jur)).range([0, w]).padding(0.15);
    const y = d3.scaleLinear().domain([0, d3.max(data, d => d.value) || 1]).nice().range([h, 0]);

    g.append('g').attr('transform', `translate(0,${h})`).call(d3.axisBottom(x));
    g.append('g').call(d3.axisLeft(y).ticks(4));

    const barFill = (window.APP_THEME && window.APP_THEME.accent) ? window.APP_THEME.accent : '#4c78a8';
    const barHover = palette[2] || '#ff7f0e';
    const bars = g.selectAll('.bar').data(data).enter().append('rect').attr('class', 'bar')
      .attr('x', d => x(d.jur)).attr('y', d => y(d.value)).attr('width', x.bandwidth()).attr('height', d => h - y(d.value))
      .attr('fill', barFill)
      .on('mouseover', function (event, d) { showMiniTooltip(event, `${d.jur} — ${year}: $${d.value.toLocaleString()}`); d3.select(this).attr('fill', barHover); })
      .on('mouseout', function () { hideMiniTooltip(); d3.select(this).attr('fill', barFill); })
      .on('click', function (event, d) { alert(`${d.jur}\nYear: ${year}\nTotal fines: $${d.value.toLocaleString()}`); });
  }

  // Draw Pie Chart
  function drawPieChart(year) {
    const data = JURS.map(j => ({ jur: j, value: finesByJurisdiction[year] && finesByJurisdiction[year][j] != null ? finesByJurisdiction[year][j] : 0 }));
    pieEl.innerHTML = '';
    const width = pieEl.clientWidth || 320;
    const height = 160;
    const radius = Math.min(width, height) / 2 - 10;
    const svg = d3.select(pieEl).append('svg').attr('width', width).attr('height', height).append('g').attr('transform', `translate(${width / 2},${height / 2})`);
    const pie = d3.pie().value(d => d.value)(data);
    const arc = d3.arc().innerRadius(0).outerRadius(radius);
    const palette2 = (window.APP_THEME && window.APP_THEME.palette) ? window.APP_THEME.palette : d3.schemeTableau10;
    const color = d3.scaleOrdinal().domain(JURS).range(palette2);

    const slices = svg.selectAll('path').data(pie).enter().append('path').attr('d', arc).attr('fill', d => color(d.data.jur)).attr('stroke', '#fff').attr('stroke-width', 1)
      .on('mouseover', function (event, d) { showMiniTooltip(event, `${d.data.jur} — ${year}: $${d.data.value.toLocaleString()}`); d3.select(this).attr('opacity', 0.8); })
      .on('mouseout', function () { hideMiniTooltip(); d3.select(this).attr('opacity', 1); })
      .on('click', function (event, d) { alert(`${d.data.jur}\nYear: ${year}\nTotal fines: $${d.data.value.toLocaleString()}`); });
  }

  // Small floating tooltip used by charts
  let miniTipEl = null;
  function createMiniTip() {
    if (!miniTipEl) {
      miniTipEl = document.createElement('div');
      miniTipEl.style.position = 'absolute';
      miniTipEl.style.pointerEvents = 'none';
      miniTipEl.style.background = 'rgba(255,255,255,0.95)';
      miniTipEl.style.border = '1px solid #ccc';
      miniTipEl.style.padding = '6px 8px';
      miniTipEl.style.borderRadius = '4px';
      miniTipEl.style.fontSize = '12px';
      const textColor = getComputedStyle(document.documentElement).getPropertyValue('--text').trim() || '#08263a';
      miniTipEl.style.color = textColor;
      miniTipEl.style.display = 'none';
      document.body.appendChild(miniTipEl);
    }
  }
  function showMiniTooltip(event, html) {
    createMiniTip();
    miniTipEl.innerHTML = html;
    miniTipEl.style.left = (event.pageX + 10) + 'px';
    miniTipEl.style.top = (event.pageY + 10) + 'px';
    miniTipEl.style.display = 'block';
  }
  function hideMiniTooltip() { if (miniTipEl) miniTipEl.style.display = 'none'; }

  function renderAll() {
    const year = Number(chartYearRange.value);
    chartYearDisplay.textContent = String(year);
    drawLineChart();
    drawBarChart(year);
    drawPieChart(year);
  }

  // Wire controls
  chartYearRange.addEventListener('input', () => renderAll());
  jurCheckboxes.addEventListener('change', () => renderAll());

  // Show data modal: build a small table of jurisdiction values and percentages
  function buildChartDataHtml(year) {
    const data = JURS.map(j => ({ jur: j, value: finesByJurisdiction[year] && finesByJurisdiction[year][j] != null ? finesByJurisdiction[year][j] : 0 }));
    const sum = d3.sum(data, d => d.value);
    let html = `<div class="small text-muted mb-2">Year: ${year} — Total: ${sum.toLocaleString()}</div>`;
    html += '<div class="table-responsive"><table class="table table-sm"><thead><tr><th>Jurisdiction</th><th class="text-end">Value</th><th class="text-end">Share</th></tr></thead><tbody>';
    data.forEach(d => {
      const pct = sum > 0 ? ((d.value / sum) * 100).toFixed(1) + '%' : '0.0%';
      html += `<tr><td>${d.jur}</td><td class="text-end">${d.value.toLocaleString()}</td><td class="text-end">${pct}</td></tr>`;
    });
    html += '</tbody></table></div>';
    return { html, data, sum };
  }

  const showBtn = document.getElementById('showDataBtn');
  if (showBtn) {
    showBtn.addEventListener('click', () => {
      const year = Number(chartYearRange.value);
      const out = buildChartDataHtml(year);
      const bodyEl = document.getElementById('dataModalBody');
      if (bodyEl) bodyEl.innerHTML = out.html;
      if (typeof bootstrap !== 'undefined' && document.getElementById('dataModal')) {
        const modal = new bootstrap.Modal(document.getElementById('dataModal'));
        modal.show();
      } else {
        // fallback: open simple window with data
        alert('Chart data for ' + year + '\n\n' + out.data.map(d => `${d.jur}: ${d.value}`).join('\n'));
      }
    });
  }

  // Wait for data then render
  waitForData(() => {
    // Ensure controls default values reflect current state
    if (document.getElementById('chartYearRange')) document.getElementById('chartYearRange').value = 2024;
    renderAll();
  });
})();
