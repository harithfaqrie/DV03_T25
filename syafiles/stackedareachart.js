// Stacked area chart: supports "2008-2024 area chart.csv" and "youngvsolder area chart.csv"
// Place CSV files in ./data/ relative to this HTML.
(function(){
  document.addEventListener('DOMContentLoaded', async ()=>{
    if (typeof d3 === 'undefined') {
      console.error('D3 missing. Add <script src="https://d3js.org/d3.v7.min.js"></script>');
      return;
    }

    // control elements already in HTML: #dataset-select, #reset-btn
    // We'll add jurisdiction filter & age overlay checkbox programmatically if not present.
    const controlsRoot = d3.select('#controls');
    // add jurisdiction filter
    if (controlsRoot.select('#jurisdiction-filter').empty()) {
      controlsRoot.append('label').text(' Jurisdiction: ').style('font-weight','600');
      controlsRoot.append('select').attr('id','jurisdiction-filter').style('margin-right','12px')
        .append('option').attr('value','all').text('All');
    }
    // add age-overlay toggle
    if (controlsRoot.select('#age-overlay').empty()) {
      const wrap = controlsRoot.append('label').style('display','inline-flex').style('align-items','center').style('gap','6px');
      wrap.append('input').attr('type','checkbox').attr('id','age-overlay');
      wrap.append('span').text('Show age-group overlay (Under25 / Over25)');
    }

    const select = document.getElementById('dataset-select');
    const ageCheckbox = document.getElementById('age-overlay');
    const jurFilter = document.getElementById('jurisdiction-filter');
    const chartEl = d3.select('#chart');
    if (!chartEl.node()) return;

    // fallback map for filenames with/without spaces
    const fallback = {
      './data/2008-2024 area chart.csv': './data/2008-2024_area_chart.csv',
      './data/youngvsolder area chart.csv': './data/youngvsolder_area_chart.csv'
    };
    async function fetchCsv(path){
      const tries = [path, encodeURI(path), fallback[path]].filter(Boolean);
      for(const u of tries){
        try{
          const res = await fetch(u);
          if (!res.ok) throw new Error(res.status+' '+u);
          const txt = await res.text();
          return {txt, url:u};
        } catch(e){ /* try next */ }
      }
      throw new Error('Unable to load CSV: ' + path);
    }

    // layout
    const fullW = 980, fullH = 460;
    const margin = {top:28,right:20,bottom:48,left:70};
    const W = fullW - margin.left - margin.right, H = fullH - margin.top - margin.bottom;

    // svg once
    chartEl.html('');
    const svg = chartEl.append('svg').attr('viewBox',`0 0 ${fullW} ${fullH}`).attr('width','100%');
    const g = svg.append('g').attr('transform',`translate(${margin.left},${margin.top})`);
    const xAxisG = g.append('g').attr('transform',`translate(0,${H})`);
    const yAxisG = g.append('g');
    const tooltip = d3.select('body').append('div').attr('class','sa-tooltip').style('display','none');

    const xScaleNum = d3.scaleLinear().range([0,W]);
    const xScaleCat = d3.scalePoint().range([0,W]).padding(0.5);
    const yScale = d3.scaleLinear().range([H,0]);
    // stronger, accessible palette for jurisdictions
    const palette = ['#1f77b4','#ff7f0e','#2ca02c','#d62728','#9467bd','#8c564b','#e377c2','#7f7f7f','#bcbd22','#17becf'];
    const color = d3.scaleOrdinal().range(palette);

    let rawMain = [], mainKeys = [], xKeyMain;
    let ageData = [], ageKeys = [], xKeyAge;

    // load both CSVs
    async function loadAll() {
      try {
        const mainRes = await fetchCsv('./data/2008-2024 area chart.csv');
        const ageRes = await fetchCsv('./data/youngvsolder area chart.csv');

        const main = d3.csvParse(mainRes.txt);
        const age = d3.csvParse(ageRes.txt);

        // normalize main
        xKeyMain = main.columns[0];
        main.forEach(d=>{
          const raw = d[xKeyMain]; const n = +raw; d[xKeyMain] = isNaN(n)? raw : n;
          main.columns.slice(1).forEach(k=> d[k] = d[k]===''||d[k]===undefined ? 0 : +d[k]);
        });
        rawMain = main; mainKeys = main.columns.slice(1);
        color.domain(mainKeys);

        // populate jurisdiction dropdown (All + keys)
        const jurSel = d3.select('#jurisdiction-filter');
        jurSel.selectAll('option.jur').data(['all',...mainKeys])
          .join('option').attr('class','jur').attr('value', d=>d).text(d=> d==='all' ? 'All' : d);

        // normalize age
        xKeyAge = age.columns[0];
        age.forEach(d=>{
          const rv = d[xKeyAge]; const rn = +rv; d[xKeyAge] = isNaN(rn)? rv : rn;
          // ensure keys Under25 & Over25 exist (case-insensitive)
          age.columns.slice(1).forEach(k=> d[k] = d[k]===''||d[k]===undefined ? 0 : +d[k]);
        });
        ageData = age;
        ageKeys = age.columns.slice(1);

        // initial render
        render(mainKeys); // show all jurisdictions stacked by default
      } catch (err) {
        chartEl.html(`<div style="padding:12px;color:#a00;">Load error: ${err.message}</div>`);
        console.error(err);
      }
    }

    // wiring controls: legend & jur filter & overlay checkbox & reset
    d3.select('#reset-btn').on('click', ()=> {
      render(mainKeys);
      d3.selectAll('.sa-legend .item').style('opacity',1).select('div:nth-child(2)').style('text-decoration','none');
      d3.select('#jurisdiction-filter').property('value','all');
      d3.select('#age-overlay').property('checked', false);
    });

    d3.select('#age-overlay').on('change', ()=> {
      // re-render with current active keys (legend state)
      const active = getActiveKeysFromLegend() || mainKeys.slice();
      render(active);
    });

    d3.select('#jurisdiction-filter').on('change', function() {
      const v = this.value;
      if (v === 'all') render(getActiveKeysFromLegend() || mainKeys.slice());
      else render([v]); // single jurisdiction stacked (effectively area for that jurisdiction)
    });

    // legend state helper
    function getActiveKeysFromLegend(){
      const nodes = d3.selectAll('.sa-legend .item').nodes();
      if (!nodes || !nodes.length) return null;
      const active = [];
      nodes.forEach(n=>{
        const key = n.__data__;
        const opacity = d3.select(n).select('div.swatch').style('opacity');
        if (opacity === '' || +opacity > 0.4) active.push(key);
      });
      return active;
    }

    // main render function: activeKeys = [] -> render those stacks
    function render(activeKeys){
      if (!rawMain.length) return;
      const numericX = typeof rawMain[0][xKeyMain] === 'number';
      const stack = d3.stack().keys(activeKeys.length ? activeKeys : mainKeys);
      const dataSeries = stack(rawMain);

      // x domain
      if (numericX) xScaleNum.domain(d3.extent(rawMain, d=>d[xKeyMain]));
      else xScaleCat.domain(rawMain.map(d=>d[xKeyMain]));

      const maxY = d3.max(dataSeries, s=> d3.max(s, d=> d[1])) || 0;
      yScale.domain([0, maxY]).nice();

      // axes
      if (numericX) xAxisG.call(d3.axisBottom(xScaleNum).ticks(Math.min(10, rawMain.length)).tickFormat(d3.format('d')));
      else xAxisG.call(d3.axisBottom(xScaleCat)).selectAll("text").attr("transform","rotate(-20)").style("text-anchor","end");
      yAxisG.call(d3.axisLeft(yScale).ticks(6).tickFormat(d3.format('.2s')));

      // bind layers
      const layers = g.selectAll('.layer').data(dataSeries, d=>d.key);
      layers.exit().remove();
      const enter = layers.enter().append('g').attr('class','layer');
      enter.append('path').attr('class','area').attr('stroke','#fff').attr('stroke-width',0.6).attr('fill-opacity',0.95);
      const merged = enter.merge(layers);

      merged.select('.area')
        .attr('fill', d=> color(d.key))
        .on('mousemove', function(event, d){
          const [mx] = d3.pointer(event, this);
          let idx = 0;
          if (numericX){
            const inv = xScaleNum.invert(mx);
            const bis = d3.bisector(p=>p[xKeyMain]).left;
            idx = Math.max(0, Math.min(rawMain.length-1, bis(rawMain, inv)));
          } else {
            const pts = rawMain.map((p,i)=> ({i, x: numericX? xScaleNum(p[xKeyMain]) : xScaleCat(p[xKeyMain])}));
            let nearest = pts.reduce((a,b)=> Math.abs(b.x-mx) < Math.abs(a.x-mx)? b:a, pts[0]);
            idx = nearest.i;
          }
          const datum = rawMain[idx];
          const seriesValue = (d[idx] ? d[idx][1] - d[idx][0] : 0);
          // find age values for same year in ageData
          const ageRow = ageData.find(r => String(r[xKeyAge]) === String(datum[xKeyMain]));
          const under = ageRow ? (ageRow['Under25']||ageRow['under25']||ageRow['UNDER25']||0) : 0;
          const over = ageRow ? (ageRow['Over25']||ageRow['over25']||ageRow['OVER25']||0) : 0;
          const total = d3.sum(activeKeys.length? activeKeys : mainKeys, k => +datum[k]);
          const pctUnder = (under + over) ? Math.round((under/(under+over))*100) : 0;

          tooltip.style('display','block')
            .html(`<strong>${d.key}</strong><br/>Year: ${datum[xKeyMain]}<br/>Series: ${d3.format(',')(Math.round(seriesValue))}<br/>Stack total: ${d3.format(',')(Math.round(total))}<br/><hr style="border:none;border-top:1px solid rgba(255,255,255,0.08)"/>Under25: ${d3.format(',')(Math.round(under))}<br/>Over25: ${d3.format(',')(Math.round(over))}<br/>% Under25: ${pctUnder}%`)
            .style('left',(event.pageX+14)+'px').style('top',(event.pageY+12)+'px');
        })
        .on('mouseleave', ()=> tooltip.style('display','none'))
        .transition().duration(300)
        .attr('d', layer => d3.area()
            .x(p => numericX ? xScaleNum(p.data[xKeyMain]) : xScaleCat(p.data[xKeyMain]))
            .y0(p => yScale(p[0]))
            .y1(p => yScale(p[1]))(layer)
        );

      // draw age overlay if checked
      d3.selectAll('.age-overlay').remove();
      if (ageCheckbox.checked && ageData.length) {
        // prepare age series (Under25, Over25) aligned to main x
        const ageKeysNormalized = ageKeys.map(k => k.toString());
        const underKey = ageKeysNormalized.find(k => /under/i.test(k)) || ageKeysNormalized[0];
        const overKey = ageKeysNormalized.find(k => /over/i.test(k)) || ageKeysNormalized[1] || ageKeysNormalized[0];

        // build lines
        const line = d3.line()
          .x(d => numericX ? xScaleNum(d[xKeyAge]) : xScaleCat(d[xKeyAge]))
          .y(d => yScale(d.value));

        // ensure ageData keys are numbers for x if main is numeric
        ageData.forEach(d => { const raw = d[xKeyAge]; const n = +raw; d[xKeyAge] = isNaN(n) ? raw : n; });

        // get values mapped
        const underSeries = ageData.map(d => ({[xKeyAge]: d[xKeyAge], value: +d[underKey]}));
        const overSeries = ageData.map(d => ({[xKeyAge]: d[xKeyAge], value: +d[overKey]}));

        // scale check: if age totals > y domain, clip or adapt; we draw on same y scale intentionally (comparison)
        g.append('path').datum(underSeries).attr('class','age-overlay').attr('fill','none')
          .attr('stroke','#0b6b6b').attr('stroke-width',2.2).attr('stroke-linecap','round').attr('d', line);
        g.append('path').datum(overSeries).attr('class','age-overlay').attr('fill','none')
          .attr('stroke','#c95a1a').attr('stroke-width',2.2).attr('stroke-linecap','round').attr('d', line);

        // labels for overlays
        g.append('text').attr('class','age-overlay').attr('x', W-6).attr('y', yScale(underSeries[underSeries.length-1].value))
          .attr('text-anchor','end').attr('fill','#0b6b6b').attr('font-size','12px').text('Under25');
        g.append('text').attr('class','age-overlay').attr('x', W-6).attr('y', yScale(overSeries[overSeries.length-1].value)+14)
          .attr('text-anchor','end').attr('fill','#c95a1a').attr('font-size','12px').text('Over25');
      }

      // legend
      drawLegend(activeKeys.length ? activeKeys : mainKeys);
    }

    function drawLegend(activeKeys){
      d3.select('#chart').selectAll('.sa-legend').remove();
      const wrap = d3.select('#chart').append('div').attr('class','sa-legend').style('margin-top','10px');
      const items = wrap.selectAll('.item').data(mainKeys).enter().append('div').attr('class','item').style('display','inline-flex').style('align-items','center').style('gap','8px').style('margin-right','10px').style('cursor','pointer')
        .on('click', function(e,k){
          // toggle visibility
          const el = d3.select(this);
          const sw = el.select('div.swatch');
          const curr = +sw.style('opacity') || 1;
          sw.style('opacity', curr>0.4 ? 0.25 : 1);
          el.select('div.label').style('text-decoration', curr>0.4 ? 'line-through' : 'none');
          // update active keys array
          const shown = [];
          wrap.selectAll('.item').each(function(d){
            if (+d3.select(this).select('div.swatch').style('opacity') > 0.4) shown.push(d);
          });
          // if none shown, keep clicked one
          render(shown.length ? shown : [k]);
        });

      items.append('div').attr('class','swatch').style('width','18px').style('height','12px').style('background', d=> color(d)).style('border-radius','2px').style('opacity',1).style('border','1px solid rgba(0,0,0,0.06)');
      items.append('div').attr('class','label').text(d=> d).style('font-size','13px');
    }

    // initial load both CSVs
    loadAll();

  });
})();