// filepath: [lineplot.js](http://_vscodecontentref_/0)
// Line plot for comparison_young_older.csv — shows Younger and Older only.
// Requirements: legend multi-select, controls (position, scale, row, theme), palette blue/pink,
// stroke-width 0.2, opacity 1, straight lines, dash 5,2, labels on lines, popup tooltip & side panel, animations.
(function(){
  document.addEventListener('DOMContentLoaded', async () => {
    if (typeof d3 === 'undefined') { console.error('D3 missing'); return; }

    const DATA_PATH = './data/comparison_young_older.csv';
    const container = d3.select('#lineplot');
    const legendWrap = d3.select('#lp-legend');
    const panel = d3.select('#lp-panel');
    // create or use existing controls container placed between summary and chart
    let controlsWrap = d3.select('#lp-controls');
    if (controlsWrap.empty()){
      const main = d3.select('.lp-main');
      if (!main.empty()) main.insert('div', '#lineplot').attr('id','lp-controls').attr('class','lp-controls-box').style('margin-bottom','14px');
      controlsWrap = d3.select('#lp-controls');
    }

    // layout - increase overall svg size to match CSS and give more left margin
    const fullW = 1100, fullH = 520;
    const margin = {top: 30, right: 40, bottom: 70, left: 100};
    const W = fullW - margin.left - margin.right;
    const H = fullH - margin.top - margin.bottom;

    // colors: Older = blue, Younger = pink (bold)
    const palette = { Older: '#1f77b4', Younger: '#e91e63' };

    // interactive settings
    const settings = {
      strokeWidth: 2.2,
      strokeOpacity: 1,
      showLabels: true,
      theme: 'light',
      jurisdiction: 'All',
      ageGroup: 'All'
    };

    // svg
    container.html('');
    const svg = container.append('svg').attr('viewBox', `0 0 ${fullW} ${fullH}`).attr('width','100%');
    const g = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`);
    const xG = g.append('g').attr('transform', `translate(0,${H})`).attr('class','x-axis');
    const yG = g.append('g').attr('class','y-axis');
    const tooltip = d3.select('body').append('div').attr('class','lp-tooltip').style('display','none');

    const xScale = d3.scaleBand().range([0, W]).padding(0.2);
    let yScale = d3.scaleLinear().range([H, 0]);
    const lineGen = d3.line()
      .x(d => xScale(d.jurisdiction) + xScale.bandwidth()/2)
      .y(d => yScale(d.value));

    // overlay for hover interactions (vertical cursor)
    const hoverGroup = g.append('g').attr('class','lp-hover').style('pointer-events','none');
    const vline = hoverGroup.append('line').attr('class','lp-vline').attr('y1',0).attr('y2',H).attr('stroke','#999').attr('stroke-dasharray','3 3').style('opacity',0);

    // load CSV
    let raw;
    try {
      const res = await fetch(DATA_PATH);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      raw = d3.csvParse(await res.text());
    } catch (err) {
      container.html(`<div style="padding:12px;color:#a00;">Failed to load ${DATA_PATH}: ${err.message}</div>`);
      console.error(err); return;
    }

    // identify columns
    const cols = raw.columns.map(c => c.trim());
    const low = cols.map(c => c.toLowerCase());
    const jurIdx = low.indexOf('jurisdiction') >= 0 ? low.indexOf('jurisdiction') : (low.indexOf('state') >= 0 ? low.indexOf('state') : 0);
    const jurCol = cols[jurIdx];
    function findCol(regex){ const i = low.findIndex(c=> regex.test(c)); return i>=0 ? cols[i] : null; }
    const youngCol = findCol(/young/i) || findCol(/under.*25|u25/i);
    const olderCol = findCol(/older|over.*25|over25|25\+/i) || findCol(/older/i);
    const normCol = findCol(/license|licence|licen|pop|population|drivers|licences/i);

    if (!youngCol || !olderCol) {
      container.html(`<div style="padding:12px;color:#a00;">CSV must include 'young' and 'older' columns. Found: ${cols.join(', ')}</div>`);
      return;
    }

    // prepare data (include optional normalization column if present)
    const dataByJur = raw.map(r => ({
      jurisdiction: r[jurCol] || r[cols[0]],
      Younger: + (r[youngCol] || 0),
      Older: + (r[olderCol] || 0),
      norm: normCol ? (+r[normCol] || null) : null
    }));

    const origPlotData = ['Older','Younger'].map(key => ({
      key,
      color: palette[key],
      // store baseValue and norm per point; displayed value is computed at render time
      values: dataByJur.map(d => ({ jurisdiction: d.jurisdiction, baseValue: +d[key], norm: d.norm }))
    }));

    // active series (multi-select)
    let active = new Set(origPlotData.map(s => s.key));

    // truncation helper for long series names
    function trunc(text, n=20){
      if (!text) return '';
      return text.length > n ? text.slice(0,n-1) + '…' : text;
    }

    // build controls UI and initial render (buildControls uses dataByJur)
    buildControls();
    applyTheme();
    render();
    updateLegend();
    renderNotes();

    // Reset behavior is handled by the Reset View button created in buildControls()

    function render(){
      // clear old endpoint labels
      svg.selectAll('.lp-endlabel').remove();

      // apply search and topN filtering to origPlotData to create plotData used for rendering
      let plotData = origPlotData.map(d => ({ key: d.key, color: d.color, values: d.values.slice() }));
      // filter by selected jurisdiction
      if (settings.jurisdiction && settings.jurisdiction !== 'All'){
        plotData.forEach(s => { s.values = s.values.filter(v => v.jurisdiction === settings.jurisdiction); });
      }
      // filter series by ageGroup selection
      if (settings.ageGroup && settings.ageGroup !== 'All'){
        const keep = settings.ageGroup === 'Younger' ? 'Younger' : 'Older';
        plotData = plotData.filter(p => p.key === keep);
      }
      // Top N filter removed per request

      // compute displayed values (use base values from data)
      plotData.forEach(s => {
        s.values = s.values.map(v => {
          const base = v.baseValue || v.value || 0;
          return { jurisdiction: v.jurisdiction, value: base, baseValue: base, norm: v.norm };
        });
      });

      // store filtered plotData for other functions
      const filteredPlotData = plotData;

      // domains
      xScale.domain((filteredPlotData[0] || {values:[]}).values.map(d=>d.jurisdiction));
      let allValues = filteredPlotData.flatMap(s => s.values.map(v=> v.value));
      const yMax = d3.max(allValues) || 1;
      // use linear scale
      yScale = d3.scaleLinear().range([H,0]).domain([0, yMax]).nice();

      // gridlines (horizontal) - draw behind the series
      const gridStroke = container.classed('dark-theme') ? 'rgba(255,255,255,0.04)' : '#edf2f8';
      const yGrid = g.selectAll('.y-grid').data([null]);
      yGrid.enter().append('g').attr('class','y-grid').merge(yGrid)
        .attr('transform', null)
        .call(d3.axisLeft(yScale).ticks(6).tickSize(-W).tickFormat(''));
      // style grid lines and remove axis path
      g.selectAll('.y-grid').selectAll('line').attr('stroke', gridStroke).attr('stroke-width',1);
      g.selectAll('.y-grid').selectAll('path').remove();
      // ensure grid is behind other plot elements
      g.selectAll('.y-grid').lower();

      // axes
      xG.transition().duration(600).call(d3.axisBottom(xScale)).selectAll("text").attr("transform","rotate(-20)").style("text-anchor","end").style('font-weight','700');
      yG.transition().duration(600).call(d3.axisLeft(yScale).ticks(6).tickFormat(d3.format(",")).tickPadding(12)).selectAll('text').style('font-weight','700');

      // axis labels (remove previous then add)
      g.selectAll('.axis-label').remove();
      // X label: Jurisdictions
      g.append('text')
        .attr('class','axis-label x-label')
        .attr('x', W/2)
        .attr('y', H + 48)
        .attr('text-anchor','middle')
        .attr('fill', container.classed('dark-theme') ? '#e6eef8' : '#122')
        .attr('font-weight', 700)
        .text('Jurisdictions');
      // Y label: Fines (rotated) - moved further left to avoid clashing with tick values
      g.append('text')
        .attr('class','axis-label y-label')
        .attr('transform', 'rotate(-90)')
        .attr('x', -H/2)
        .attr('y', -70)
        .attr('text-anchor','middle')
        .attr('fill', container.classed('dark-theme') ? '#e6eef8' : '#122')
        .attr('font-weight', 700)
        .attr('font-size', 14)
        .text('Fines');

      // series binding
      const seriesSel = g.selectAll('.lp-series').data(filteredPlotData, d=>d.key);
      seriesSel.exit().transition().duration(400).style('opacity',0).remove();
      const sEnter = seriesSel.enter().append('g').attr('class','lp-series').style('opacity',0);
      sEnter.append('path').attr('class','lp-line').attr('fill','none');
      sEnter.append('g').attr('class','lp-points');
      sEnter.transition().duration(600).style('opacity',1);
      const series = sEnter.merge(seriesSel);

      series.each(function(s){
        const node = d3.select(this);
        const visible = active.has(s.key);
        node.style('display', visible ? null : 'none');

        // lines with interactive settings
        node.select('.lp-line')
          .datum(s.values)
          .transition().duration(600)
          .attr('d', lineGen)
          .attr('stroke', s.color)
          .attr('stroke-width', settings.strokeWidth * (container.classed('dark-theme') ? 1.6 : 1))
          .attr('stroke-opacity', settings.strokeOpacity)
          .attr('stroke-dasharray', null);

        // points
        const pts = node.select('.lp-points').selectAll('circle').data(s.values, d=> d.jurisdiction);
        pts.exit().transition().duration(300).attr('r',0).remove();
        pts.enter().append('circle')
          .attr('r', 3.2)
          .attr('fill', s.color)
          .attr('stroke', '#fff')
          .attr('stroke-width', 0.6)
          .on('mousemove', (event,d) => {
            // small inline tooltip for points
            tooltip.style('display','block').html(`<strong style="font-weight:700">${s.key}</strong><br/>${d.jurisdiction}<br/>${d3.format(',')(Math.round(d.value))}`)
              .style('left',(event.pageX+12)+'px').style('top',(event.pageY+10)+'px');
          })
          .on('mouseleave', ()=> tooltip.style('display','none'))
          .on('click', (event,d) => showPanel(s.key, d))
          .merge(pts)
          .transition().duration(600)
          .attr('cx', d => xScale(d.jurisdiction) + xScale.bandwidth()/2)
          .attr('cy', d => yScale(d.value));
      });

      // draw endpoint labels (svg coordinates, offset right)
      if (settings.showLabels){
        filteredPlotData.forEach(s => {
          if (!active.has(s.key)) return;
          const last = s.values[s.values.length-1];
          if (!last) return;
          const x = margin.left + (xScale(last.jurisdiction) + xScale.bandwidth()/2) + 8;
          const y = margin.top + yScale(last.value);
          svg.append('text')
            .attr('class','lp-endlabel')
            .attr('x', x)
            .attr('y', y)
            .attr('fill', s.color)
            .attr('font-weight', 700)
            .attr('font-size', 13)
            .attr('alignment-baseline','middle')
            .attr('pointer-events','none')
            .text(trunc(s.key, 22))
            .style('opacity',0)
            .transition().duration(600).style('opacity',1);
        });
      }

      // external legend update
      updateLegend(filteredPlotData);

      // update summary totals
      renderSummary();

      // overlay for interactions: capture mouse movement on top of plotting area
      overlay.attr('width', W).attr('height', H).style('cursor','crosshair');
    }

    function updateLegend(plotDataIn){
      const plotDataLocal = plotDataIn || origPlotData;
      legendWrap.html('');
      const legend = legendWrap.selectAll('.lp-leg').data(plotDataLocal).enter().append('div').attr('class','lp-leg')
        .style('display','inline-flex').style('align-items','center').style('gap','8px').style('margin-right','10px').style('cursor','pointer')
        .on('click', function(event, d){
          if (active.has(d.key)) active.delete(d.key); else active.add(d.key);
          if (active.size === 0) active.add(d.key);
          render();
        });

      legend.append('div').style('width','18px').style('height','12px').style('background', d=> d.color).style('border-radius','2px').style('border','1px solid rgba(0,0,0,0.06)')
        .style('opacity', d => active.has(d.key) ? 1 : 0.25);
      legend.append('div').text(d => d.key).style('font-size','13px').style('font-weight','700').style('text-decoration', d => active.has(d.key) ? 'none' : 'line-through');
    }


    function renderSummary(){
      // compute totals based on current filters (jurisdiction and ageGroup)
      const subset = settings.jurisdiction && settings.jurisdiction !== 'All' ? dataByJur.filter(d=> d.jurisdiction === settings.jurisdiction) : dataByJur.slice();
      const youngerTotal = d3.sum(subset, d => +d.Younger || 0);
      const olderTotal = d3.sum(subset, d => +d.Older || 0);
      // big total respects the ageGroup filter: if All show both sums, otherwise show only selected group's sum
      const bigTotal = settings.ageGroup === 'All' ? (youngerTotal + olderTotal) : (settings.ageGroup === 'Younger' ? youngerTotal : olderTotal);

      const fmt = d3.format(',');
      const wrap = d3.select('#lp-summary');
      if (wrap.empty()) return;
      wrap.html('');
      const container = wrap.append('div').attr('class','lp-summary-inner').style('display','flex').style('gap','12px').style('align-items','center');

      // big total
      const big = container.append('div').attr('class','lp-total');
      big.append('div').attr('class','lp-total-number').text(fmt(Math.round(bigTotal)));
      big.append('div').attr('class','lp-total-label').text('Total fines');

      // stat cards (always show both Younger and Older totals for the selected jurisdiction scope)
      const cards = container.append('div').attr('class','lp-stats').style('display','flex').style('gap','10px');
      const ycard = cards.append('div').attr('class','lp-stat-card').style('background', '#fff').style('padding','8px 12px').style('border-radius','8px').style('box-shadow','0 6px 18px rgba(11,108,255,0.04)');
      ycard.append('div').attr('class','lp-stat-num').style('font-weight','800').style('color', palette.Younger).style('font-size','18px').text(fmt(Math.round(youngerTotal)));
      ycard.append('div').attr('class','lp-stat-label').style('font-size','12px').text('Younger');

      const ocard = cards.append('div').attr('class','lp-stat-card').style('background', '#fff').style('padding','8px 12px').style('border-radius','8px').style('box-shadow','0 6px 18px rgba(11,108,255,0.04)');
      ocard.append('div').attr('class','lp-stat-num').style('font-weight','800').style('color', palette.Older).style('font-size','18px').text(fmt(Math.round(olderTotal)));
      ocard.append('div').attr('class','lp-stat-label').style('font-size','12px').text('Older');
    }

    // create an invisible overlay rect to capture pointer events
    const overlay = g.append('rect').attr('class','lp-overlay').attr('x',0).attr('y',0).attr('width',W).attr('height',H).style('fill','transparent').style('pointer-events','all');

    // pointer interactions for crosshair and nearest-point tooltip
    overlay.on('mousemove', (event) => {
      const [mx, my] = d3.pointer(event);
      // show vertical line
      vline.attr('x1', mx).attr('x2', mx).style('opacity', 1);
      // compute nearest jurisdiction by x position
      const idx = Math.round((mx - xScale.bandwidth()/2) / xScale.step());
      // fallback: find nearest domain entry
      const domain = xScale.domain();
      let j = 0;
      if (domain && domain.length) {
        // find nearest by pixel distance
        let best = 0; let bestDist = Infinity;
        domain.forEach((d, i) => {
          const cx = xScale(d) + xScale.bandwidth()/2;
          const dist = Math.abs(cx - mx);
          if (dist < bestDist) { bestDist = dist; best = i; }
        });
        j = best;
      }
      const jur = xScale.domain()[j];
      if (!jur) return;
      // show tooltip summarizing active series values at this jurisdiction
      const parts = [];
      const rec = dataByJur.find(r => r.jurisdiction === jur);
      origPlotData.forEach(s => {
        if (!active.has(s.key)) return;
        if (!rec) return;
        const base = rec[s.key] || 0;
        const val = base;
        const fmt = d3.format(',');
        parts.push(`<span style=\"color:${s.color};font-weight:700\">${s.key}</span>: ${fmt(val)}`);
      });
      tooltip.style('display','block').html(`<strong>${jur}</strong><br/>${parts.join('<br/>')}`)
        .style('left',(event.pageX+12)+'px').style('top',(event.pageY+10)+'px');
    }).on('mouseleave', ()=> { vline.style('opacity',0); tooltip.style('display','none'); });

    function buildControls(){
      controlsWrap.html('');
      // Controls box: Jurisdiction dropdown, Age group dropdown, Reset View
      controlsWrap.style('display','block').style('padding','12px').style('border-radius','10px').style('background','#fff').style('border','1px solid rgba(2,6,23,0.03)').style('box-shadow','0 8px 24px rgba(11,108,255,0.03)');

      controlsWrap.append('label').style('font-weight','700').style('display','block').style('margin-bottom','6px').text('Jurisdiction:');
      const jurSelect = controlsWrap.append('select').attr('id','lp-jur').style('width','100%').style('padding','8px').style('border-radius','6px');
      jurSelect.append('option').attr('value','All').text('All');
      // populate jurisdictions from data
      dataByJur.forEach(d => {
        jurSelect.append('option').attr('value', d.jurisdiction).text(d.jurisdiction);
      });
      jurSelect.on('change', function(){ settings.jurisdiction = this.value; render(); });

      controlsWrap.append('label').style('font-weight','700').style('display','block').style('margin','12px 0 6px 0').text('Age Group:');
      const age = controlsWrap.append('select').attr('id','lp-age').style('width','100%').style('padding','8px').style('border-radius','6px');
      age.selectAll('option').data(['All','Younger','Older']).enter().append('option').attr('value', d=>d).text(d=>d);
      age.on('change', function(){ settings.ageGroup = this.value; if (this.value === 'All') active = new Set(origPlotData.map(s=>s.key)); else active = new Set([this.value]); render(); });

      controlsWrap.append('button').attr('id','lp-reset-view').attr('class','reset-btn').style('margin-top','12px').text('Reset View').on('click', () => {
        settings.jurisdiction = 'All'; settings.ageGroup = 'All';
        d3.select('#lp-jur').property('value','All');
        d3.select('#lp-age').property('value','All');
        active = new Set(origPlotData.map(s => s.key));
        render();
      });

      // per-capita toggle (enabled only if a normalization column was detected)
      // (Per-capita option removed - not required)

      // theme toggle (dark/light)
      const themeRow = controlsWrap.append('div').style('margin-top','10px').style('display','flex').style('gap','8px').style('align-items','center');
      themeRow.append('input').attr('type','checkbox').attr('id','lp-theme-toggle').property('checked', settings.theme === 'dark').on('change', function(){
        settings.theme = this.checked ? 'dark' : 'light';
        applyTheme();
        render();
      });
      themeRow.append('label').attr('for','lp-theme-toggle').style('font-weight','700').text('Dark theme');

      // no legend repositioning; legend stays under chart
    }

    function positionLegend(){
      // place legend inside the right-side panel if present
      legendWrap.style('display','flex').style('flex-wrap','wrap');
      const side = d3.select('#lp-side');
      if (!side.empty()){
        side.node().insertBefore(legendWrap.node(), side.select('#lp-panel').node());
      } else {
        // fallback: keep previous behaviour (top)
        container.node().parentNode.insertBefore(legendWrap.node(), container.node());
      }
    }

    function applyTheme(){
      // scope theme to the chart container only
      container.classed('dark-theme', settings.theme === 'dark');
      // keep tooltip color in sync with chart theme
      if (container.classed('dark-theme')){
        tooltip.style('background','#0b1220').style('color','#e6eef8');
      } else {
        tooltip.style('background','#fff').style('color','#111');
      }
      // update gridline color and hover line for the current chart theme
      const gridStroke = container.classed('dark-theme') ? 'rgba(255,255,255,0.04)' : '#edf2f8';
      g.selectAll('.y-grid').selectAll('line').attr('stroke', gridStroke);
      // update hover vertical line contrast
      vline.attr('stroke', container.classed('dark-theme') ? 'rgba(255,255,255,0.18)' : '#999');
    }

    function showPanel(seriesKey, datum){
      panel.style('display','block').style('border-left','1px solid #eee').style('padding','8px').attr('aria-hidden', 'false');
      const fmt = d3.format(',');
      panel.html(`<strong>${seriesKey}</strong><br/>Jurisdiction: ${datum.jurisdiction}<br/>Value: ${fmt(datum.value)}`);
      panel.style('transform','translateX(8px)').style('opacity',0).transition().duration(300).style('transform','translateX(0)').style('opacity',1);
    }

    function renderNotes(){
      const wrap = d3.select('#lp-notes');
      if (wrap.empty()) return;
      wrap.html('');
      const card = wrap.append('div').attr('class','notes-card');
      const header = wrap.append('div').attr('class','notes-header');
      header.append('div').attr('class','notes-title').text('Notes & Context');
      const toggle = header.append('div').attr('class','notes-toggle').text('Hide').style('cursor','pointer');
      const body = wrap.append('div').attr('class','notes-body');
      body.html(`
        <p><strong>Top takeaways</strong></p>
        <ul>
          <li><strong>Trend:</strong> Older drivers show larger absolute fines in VIC and QLD; Younger fines are lower but show peaks in NSW and VIC.</li>
          <li><strong>Contrast:</strong> Enforcement intensity and reporting differences can drive jurisdictional differences; consider normalizing by licence counts if population/license data become available.</li>
          <li><strong>Action:</strong> Investigate per-licence rates or per-capita measures as a next step (requires additional population/license columns).</li>
        </ul>
        <div class='notes-meta'>Data source: <em>comparison_young_older.csv</em>. Last updated: ${new Date().toLocaleDateString()}.</div>
      `);
      // collapsed toggle
      let collapsed = false;
      toggle.on('click', () => {
        collapsed = !collapsed;
        if (collapsed){ wrap.classed('collapsed', true); toggle.text('Show'); }
        else { wrap.classed('collapsed', false); toggle.text('Hide'); }
      });
    }

  });
})();