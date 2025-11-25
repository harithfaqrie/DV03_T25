// filepath: [lineplot.js](http://_vscodecontentref_/0)
// Line plot for comparison_young_older.csv — shows Young and Older only.
// Requirements: legend multi-select, controls (position, scale, row, theme), palette blue/pink,
// stroke-width 0.2, opacity 1, straight lines, dash 5,2, labels on lines, popup tooltip & side panel, animations.
(function(){
  document.addEventListener('DOMContentLoaded', async () => {
    if (typeof d3 === 'undefined') { console.error('D3 missing'); return; }

    const DATA_PATH = './data/comparison_young_older.csv';
    const container = d3.select('#lineplot');
    const legendWrap = d3.select('#lp-legend');
    const panel = d3.select('#lp-panel');
    const resetBtn = document.getElementById('lp-reset');

    // layout
    const fullW = 980, fullH = 420;
    const margin = {top: 30, right: 20, bottom: 60, left: 72};
    const W = fullW - margin.left - margin.right;
    const H = fullH - margin.top - margin.bottom;

    // colors: Older = blue, Young = pink (bold)
    const palette = { Older: '#1f77b4', Young: '#e91e63' };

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

    if (!youngCol || !olderCol) {
      container.html(`<div style="padding:12px;color:#a00;">CSV must include 'young' and 'older' columns. Found: ${cols.join(', ')}</div>`);
      return;
    }

    // prepare data (exclude other series)
    const dataByJur = raw.map(r => ({
      jurisdiction: r[jurCol] || r[cols[0]],
      Young: + (r[youngCol] || 0),
      Older: + (r[olderCol] || 0)
    }));

    const plotData = ['Older','Young'].map(key => ({
      key,
      color: palette[key],
      values: dataByJur.map(d => ({ jurisdiction: d.jurisdiction, value: +d[key] }))
    }));

    // active series (multi-select)
    let active = new Set(plotData.map(s => s.key));

    // truncation helper for long series names
    function trunc(text, n=20){
      if (!text) return '';
      return text.length > n ? text.slice(0,n-1) + '…' : text;
    }

    // initial render
    render();
    updateLegend();

    // only Reset control remains
    resetBtn.addEventListener('click', ()=> {
      active = new Set(plotData.map(s => s.key));
      render();
    });

    function render(){
      // clear old endpoint labels
      svg.selectAll('.lp-endlabel').remove();

      // domains
      xScale.domain(plotData[0].values.map(d=>d.jurisdiction));
      const allValues = plotData.flatMap(s => s.values.map(v=> v.value));
      const yMax = d3.max(allValues) || 1;
      yScale = d3.scaleLinear().range([H,0]).domain([0, yMax]).nice();

      // axes
      xG.transition().duration(600).call(d3.axisBottom(xScale)).selectAll("text").attr("transform","rotate(-20)").style("text-anchor","end").style('font-weight','700');
      yG.transition().duration(600).call(d3.axisLeft(yScale).ticks(6).tickFormat(d3.format(","))).selectAll('text').style('font-weight','700');

      // series binding
      const seriesSel = g.selectAll('.lp-series').data(plotData, d=>d.key);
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

        // bold solid lines
        node.select('.lp-line')
          .datum(s.values)
          .transition().duration(600)
          .attr('d', lineGen)
          .attr('stroke', s.color)
          .attr('stroke-width', 2.2)
          .attr('stroke-opacity', 1)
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
      plotData.forEach(s => {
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

      // external legend update
      updateLegend();
    }

    function updateLegend(){
      legendWrap.html('');
      const legend = legendWrap.selectAll('.lp-leg').data(plotData).enter().append('div').attr('class','lp-leg')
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

    function showPanel(seriesKey, datum){
      panel.style('display','block').style('border-left','1px solid #eee').style('padding','8px').attr('aria-hidden', 'false');
      panel.html(`<strong>${seriesKey}</strong><br/>Jurisdiction: ${datum.jurisdiction}<br/>Value: ${d3.format(',')(Math.round(datum.value))}`);
      panel.style('transform','translateX(8px)').style('opacity',0).transition().duration(300).style('transform','translateX(0)').style('opacity',1);
    }

  });
})();