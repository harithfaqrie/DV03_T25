(function(){
  document.addEventListener('DOMContentLoaded', async ()=> {
    if (typeof d3 === 'undefined') { console.error('D3 missing'); return; }

    const CSV = './data/jurisdiction_highest_fines.csv';
    const container = d3.select('#barchart-jur');
    const legendWrap = d3.select('#bc-legend-jur');
    const tooltip = d3.select('body').append('div').attr('class','bc-tooltip').style('display','none');

    async function fetchCsv(path){
      try {
        const r = await fetch(path);
        if (!r.ok) throw new Error('HTTP ' + r.status + ' ' + path);
        const txt = await r.text();
        return {txt, url: path};
      } catch(e){ throw e; }
    }

    let raw;
    try {
      const res = await fetchCsv(CSV);
      raw = d3.csvParse(res.txt);
      console.log('jur barchart: loaded', res.url);
    } catch(err){
      container.html(`<div style="padding:12px;color:#a00;">Failed to load ${CSV}: ${err.message}</div>`);
      console.error(err);
      return;
    }

    if (!raw || !raw.columns || raw.columns.length < 2) {
      container.html('<div style="padding:12px;color:#a00;">CSV must contain at least two columns: jurisdiction and value.</div>');
      return;
    }

    // find jurisdiction column (common names) and a numeric value column
    const cols = raw.columns.map(c=>c.trim());
    const low = cols.map(c=>c.toLowerCase());
    const jurCandidates = ['jurisdiction','state','jur','region','area'];
    let jurCol = cols[0];
    for (const cand of jurCandidates){
      const i = low.indexOf(cand);
      if (i>=0){ jurCol = cols[i]; break; }
    }
    // find numeric column by sampling
    let valueCol = null;
    for (let i=0;i<cols.length;i++){
      if (cols[i]===jurCol) continue;
      let numericCount=0, total=0;
      for (const r of raw){
        const v = r[cols[i]];
        if (v!=null && v.toString().trim()!==''){
          total++;
          if (!isNaN(+v)) numericCount++;
        }
      }
      if (numericCount >= Math.max(1, Math.floor(total*0.5))){ valueCol = cols[i]; break; }
    }
    if (!valueCol) valueCol = cols[cols.length-1];

    // prepare data
    const data = raw.map(r=> ({
      jur: (r[jurCol] || '').toString(),
      value: + (r[valueCol] || 0)
    })).filter(d=> d.jur);

    data.sort((a,b)=> b.value - a.value);

    // layout
    const fullW = Math.min(1100, Math.max(600, container.node().getBoundingClientRect().width || 800));
    const fullH = 300;
    const margin = {top:20,left:72,right:20,bottom:60};
    const W = fullW - margin.left - margin.right;
    const H = fullH - margin.top - margin.bottom;

    container.html('');
    const svg = container.append('svg').attr('viewBox', `0 0 ${fullW} ${fullH}`).attr('width','100%').attr('height', fullH+'px');
    const g = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`);
    const xG = g.append('g').attr('transform', `translate(0,${H})`).attr('class','x-axis');
    const yG = g.append('g').attr('class','y-axis');

    const xScale = d3.scaleBand().domain(data.map(d=> d.jur)).range([0,W]).padding(0.22);
    const yScale = d3.scaleLinear().domain([0, d3.max(data, d=> d.value) || 1]).range([H,0]).nice();

    const colors = d3.scaleOrdinal(['#8ecae6','#ffb703','#98d89f','#ef8a8a','#caa0ff','#ececec']);

    // grid
    yG.call(d3.axisLeft(yScale).ticks(6).tickSize(-W).tickFormat(''));
    g.selectAll('.y-axis .tick line').attr('stroke','#e8e8e8');

    // bars
    const bars = g.selectAll('.jur-bar').data(data).enter().append('g').attr('class','jur-bar');
    bars.append('rect')
      .attr('x', d=> xScale(d.jur))
      .attr('y', d=> yScale(d.value))
      .attr('width', xScale.bandwidth())
      .attr('height', d=> Math.max(2, H - yScale(d.value)))
      .attr('fill', d=> colors(d.jur))
      .attr('stroke', '#d8d8d8')
      .attr('opacity', 0.85)
      .on('mousemove', function(event,d){
        tooltip.style('display','block').attr('class','bc-tooltip').html(
          `<div style='font-weight:700;'>${d.jur}</div><div style='margin-top:6px;'>Value: <strong>${d3.format(',')(Math.round(d.value))}</strong></div>`)
          .style('left',(event.pageX+12)+'px').style('top',(event.pageY-10)+'px');
      })
      .on('mouseleave', ()=> tooltip.style('display','none'));

    xG.call(d3.axisBottom(xScale)).selectAll('text').attr('transform','rotate(0)').style('text-anchor','middle').style('font-size','0.95em');
    yG.call(d3.axisLeft(yScale).ticks(6).tickFormat(d3.format(','))).selectAll('text').style('font-weight',700);

    // axis labels
    svg.append('text').attr('class','axis-label').attr('x', margin.left + W/2).attr('y', fullH-8).attr('text-anchor','middle').attr('fill','#334').text('Jurisdiction');
    svg.append('text').attr('class','axis-label').attr('transform', `translate(18, ${margin.top + H/2}) rotate(-90)`).attr('text-anchor','middle').attr('fill','#334').text(valueCol);

    // legend (simple swatches)
    const legend = legendWrap.selectAll('.bc-leg-jur').data(data.slice(0,6)).enter().append('div').attr('class','bc-leg').style('margin-right','8px');
    legend.append('div').style('width','16px').style('height','10px').style('background', d=> colors(d.jur)).style('border-radius','2px').style('border','1px solid #ddd').style('opacity',0.9);
    legend.append('div').text(d=> d.jur).style('font-size','13px').style('font-weight',700).style('margin-left','6px');

  });
})();
