(function(){
  // Column chart: chronological bars (one bar per YEAR), colored by YEAR.
  const run = async () => {
    if (typeof d3 === 'undefined') { console.error('D3 missing'); return; }
    //const DATA = './data/total_fines_2008-2024 column.csv';
    // try multiple candidate paths (handles spaces/underscores/missing "column" etc.)
    const DATA_CANDIDATES = [
      './data/total_fines_2008-2024 column.csv',
      './data/total_fines_2008-2024_column.csv',
      './data/total_fines_2008-2024-column.csv',
      './data/total_fines_2008-2024.csv',
    ].map(p => encodeURI(p));
    async function fetchFirstSuccess(paths){
      for (const p of paths){
        try {
          const res = await fetch(p);
          if (res.ok) return { res, path: p };
          console.warn('CSV not found (HTTP ' + res.status + '):', p);
        } catch(e){
          console.warn('Fetch failed for', p, e);
        }
      }
      throw new Error('None of candidate CSV paths returned success');
    }

    const container = d3.select('#columnchart');
    const legendWrap = d3.select('#col-legend');
    const notesWrap = d3.select('#col-notes');
    const summaryWrap = d3.select('#col-summary');

    // ensure controls container exists
    let controls = d3.select('#col-controls');
    if (controls.empty()){
      const card = d3.select('.chart-card');
      if (!card.empty()) card.append('div').attr('id','col-controls').style('margin-bottom','12px');
      controls = d3.select('#col-controls');
    }

    // basic layout: use a stable full width so bars render across the card
    const fullW = 1100, fullH = 520;
    // reduce top/bottom margins to give the plot more vertical room for taller bars
    const margin = {top: 20, right: 20, bottom: 90, left: 84};
    const W = fullW - margin.left - margin.right;
    const H = fullH - margin.top - margin.bottom;

    container.html('Loading chart...');

    let raw;
    try {
      const { res, path } = await fetchFirstSuccess(DATA_CANDIDATES);
      raw = d3.csvParse(await res.text());
      console.log('Loaded CSV from', path);
      console.log('Parsed CSV rows (first 5):', raw.slice(0,5));
    } catch (err) {
      container.html(`<div style="padding:12px;color:#a00;">Failed to load CSV. Put your CSV in ./data/ and name it one of: total_fines_2008-2024 column.csv OR total_fines_2008-2024_column.csv OR total_fines_2008-2024.csv<br/><small>${err.message}</small></div>`);
      console.error(err);
      return;
    }

    // normalize and extract years/methods
    // detect the numeric column (tolerant to header-case/variants)
    let valueKey = 'Sum(FINES)';
    if (raw.length && !(valueKey in raw[0])) {
      valueKey = Object.keys(raw[0]).find(k => /sum.*fine/i.test(k)) 
              || Object.keys(raw[0]).find(k => /fine/i.test(k))
              || Object.keys(raw[0])[2] // fallback to 3rd column often used for values
              || Object.keys(raw[0])[0];
    }
    raw.forEach(r => { r[valueKey] = +r[valueKey]; r.YEAR = String(r.YEAR || r.Year || r.year); r.DETECTION_METHOD = r.DETECTION_METHOD || r.Detection_Method || r['Detection method'] || 'Unknown'; });
    const years = Array.from(new Set(raw.map(d=>d.YEAR))).sort((a,b)=> +a - +b);
    const methods = Array.from(new Set(raw.map(d=>d.DETECTION_METHOD))).sort();

    // aggregate: map method -> { year, value }
    const byMethod = {};
    methods.forEach(m => {
      byMethod[m] = years.map(y => {
        const rec = raw.find(r => r.YEAR === y && r.DETECTION_METHOD === m);
        return { year: y, value: rec ? rec[valueKey] : 0 };
      });
    });

    // default method selection
    const defaultMethod = methods.includes('Police issued') ? 'Police issued' : methods[0];

    // color: distinct color per year (use interpolated palette truncated to length)
    const palette = d3.scaleOrdinal().domain(years)
      .range((() => {
        const pool = d3.schemeTableau10.concat(d3.schemeSet3).concat(d3.schemeCategory10);
        // if pool too short, fill with interpolated hues
        if (pool.length >= years.length) return pool.slice(0, years.length);
        const extra = d3.quantize(d3.interpolateRainbow, years.length - pool.length);
        return pool.concat(extra).slice(0, years.length);
      })());

    // build svg
    container.html('');
    const svg = container.append('svg').attr('viewBox', `0 0 ${fullW} ${fullH}`).attr('width','100%').attr('height', fullH);
    const g = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`);

    // narrower padding so bars are wider but still have spacing
    const x = d3.scaleBand().domain(years).range([0, W]).padding(0.06);
    const y = d3.scaleLinear().range([H,0]).nice();

    const xG = g.append('g').attr('transform', `translate(0,${H})`).attr('class','x-axis');
    const yG = g.append('g').attr('class','y-axis');
    const grid = g.append('g').attr('class','y-grid');

    const tooltip = d3.select('body').append('div').attr('class','lp-tooltip').style('display','none');

    // add axes labels
    svg.append('text').attr('class','axis-label').attr('x', margin.left + W/2).attr('y', fullH - 8).attr('text-anchor','middle').style('font-weight','800').text('Year');
    svg.append('text').attr('class','axis-label').attr('transform', `translate(14, ${margin.top + H/2}) rotate(-90)`).attr('text-anchor','middle').style('font-weight','800').text('Fines');

    // render controls
    function buildControls(selected){
      // Render into the existing `#col-controls` placeholder so layout is stable
      controls = d3.select('#col-controls');
      controls.html('');
      controls.style('display','flex').style('gap','12px').style('align-items','center').style('flex-wrap','wrap');
      controls.append('label').style('font-weight','700').text('Detection method:');
      const sel = controls.append('select').attr('id','col-row').style('padding','8px').style('border-radius','6px');
      methods.forEach(m => sel.append('option').attr('value', m).text(m));
      sel.property('value', selected);
      sel.on('change', function(){ update(this.value); });

      const reset = controls.append('button').attr('id','col-reset').attr('class','reset-btn').text('Reset View').on('click', () => { sel.property('value', defaultMethod); update(defaultMethod); });
      // style the reset button to visually match the chart palette (use the first year's color)
      try {
        reset.style('background', palette(years[0])).style('color', '#fff').style('border', 'none');
      } catch(e) { /* ignore if palette not available */ }
    }

    // legend: render DOM legend below the chart (outside the SVG but inside the chart card)
    function renderLegend(){
      legendWrap.html('');
      const items = legendWrap.selectAll('.lg').data(years).enter().append('div').attr('class','lg').style('display','inline-flex').style('align-items','center').style('gap','8px').style('margin-right','12px');
      items.append('div').style('width','18px').style('height','12px').style('border-radius','3px').style('background', d=> palette(d)).style('border','1px solid rgba(0,0,0,0.06)');
      items.append('div').text(d=> d).style('font-size','12px').style('font-weight','700');
    }

    // summary
    function renderSummaryFor(method){
      const rows = byMethod[method] || [];
      const total = d3.sum(rows, d=> d.value);
      summaryWrap.html(`<div class="lp-summary-inner"><div class="lp-total"><div class="lp-total-number">${d3.format(',')(total)}</div><div class="lp-total-label">Total fines (${method})</div></div></div>`);
    }

    // update chart for selected method
    function update(method){
      const data = byMethod[method] || years.map(y => ({year:y, value:0}));
      const maxV = d3.max(data, d=> d.value) || 1;
      y.domain([0, maxV]).nice();

      // axes
      xG.call(d3.axisBottom(x)).selectAll('text').attr('transform','rotate(-30)').style('text-anchor','end');
      yG.transition().duration(600).call(d3.axisLeft(y).ticks(6).tickFormat(d3.format(',')));

      // grid
      grid.call(d3.axisLeft(y).ticks(6).tickSize(-W).tickFormat(''));
      grid.selectAll('line').attr('stroke', container.classed('dark-theme') ? 'rgba(255,255,255,0.04)' : '#edf2f8');
      grid.selectAll('path').remove();

      // join
      const bars = g.selectAll('.col-bar').data(data, d=> d.year);

      // exit
      bars.exit().transition().duration(300).attr('y', y(0)).attr('height', 0).remove();

      // enter
      const be = bars.enter().append('rect').attr('class','col-bar').attr('x', d=> x(d.year)).attr('width', x.bandwidth()).attr('y', y(0)).attr('height', 0).attr('fill', d=> palette(d.year)).attr('rx',8).attr('ry',8).style('opacity',1);
      be.on('mousemove', (event,d)=> { tooltip.style('display','block').html(`<strong>${d.year}</strong><br/>${d3.format(',')(d.value)}`).style('left',(event.pageX+12)+'px').style('top',(event.pageY+8)+'px'); })
        .on('mouseleave', ()=> tooltip.style('display','none'))
        .on('click', (event,d)=> { /* could open detailed popup */ });

      // enter + update
      be.merge(bars).transition().duration(800).attr('x', d=> x(d.year)).attr('width', x.bandwidth()).attr('y', d=> y(d.value)).attr('height', d=> Math.max(0, H - y(d.value))).attr('fill', d=> palette(d.year));

      renderSummaryFor(method);
    }


    // notes (include the short summary/paragraph requested)
    function renderNotes(){
      const summary = `This chart shows annual totals of mobile-phone-use fines (2008–2024) broken down by detection method. Use the detection-method selector above to view a single method. Values are total fines recorded for each year.`;
      notesWrap.html(`<div class="notes-title">Notes & Context</div><div class="notes-body"><p>${summary}</p><p>Data is aggregated by year and detection method; some years include multiple detection method records (e.g., camera types).</p></div>`);
    }

    // initial render
    buildControls(defaultMethod);
    renderLegend();
    renderNotes();
    update(defaultMethod);
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run);
  else run();
})();
