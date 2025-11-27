// --------------------------------------------
// FIRST BAR CHART — Age Group Fines
// --------------------------------------------
(function(){
  document.addEventListener('DOMContentLoaded', async ()=> {
    if (typeof d3 === 'undefined') { console.error('D3 missing'); return; }

    const PATH = './data/age_group_fines_bar_chart.csv';

    // DOM nodes
    const container = d3.select('#barchart');
    const jurSelect = d3.select('#bc-jur');
    const yearSelect = d3.select('#bc-year');
    const aggSelect = d3.select('#bc-agg');
    const resetButton = d3.select('#bc-reset');
    const legendWrap = d3.select('#bc-legend');

    // Chart dimensions
    const fullW = 980, fullH = 420;
    const margin = {top: 40, right: 14, bottom: 80, left: 84}; 
    const W = fullW - margin.left - margin.right;
    const H = fullH - margin.top - margin.bottom;

    container.html('');
    const svg = container.append('svg').attr('viewBox', `0 0 ${fullW} ${fullH}`).attr('width','100%');
    const g = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`);
    const xG = g.append('g').attr('transform', `translate(0,${H})`);
    const yG = g.append('g');

    const tooltip = d3.select('body').append('div').attr('class','lp-tooltip').style('display','none');
    const xScale = d3.scaleBand().range([0, W]).padding(0.22);
    const yScale = d3.scaleLinear().range([H, 0]);
    const color = d3.scaleOrdinal(d3.schemeCategory10);

    let rawData;
    const ageCol = 'AGE_GROUP';
    const fineCol = 'Sum(FINES)';

    try {
      const res = await fetch(PATH);
      if (!res.ok) throw new Error('Failed to load CSV: ' + PATH);
      const txt = await res.text();
      rawData = d3.csvParse(txt, d => ({
        age: d[ageCol],
        value: +d[fineCol] || 0 
      }));
    } catch (e) {
      container.html(`<div style="padding:12px;color:#a00;">${e.message}</div>`);
      console.error(e);
      return;
    }

    if (jurSelect.select('option').empty()) jurSelect.append('option').attr('value','All').text('All');
    if (yearSelect.select('option').empty()) yearSelect.append('option').attr('value','All').text('All');

    // Event listeners
    aggSelect.on('change', () => {
      draw();
      document.dispatchEvent(new CustomEvent('aggChange', { detail: { mode: aggSelect.property('value') }}));
    });

    jurSelect.on('change', draw);
    yearSelect.on('change', draw);

    resetButton.on('click', () => {
      jurSelect.property('value', 'All');
      yearSelect.property('value', 'All');
      aggSelect.property('value', 'count');
      draw();
      document.dispatchEvent(new CustomEvent('aggChange', { detail: { mode: 'count' } }));
    });

    draw();

    function draw(){
      let data = [...rawData].filter(d => d.value > 0);
      data.sort((a,b) => b.value - a.value);

      const aggMode = aggSelect.property('value');
      const total = d3.sum(data, d => d.value) || 1;

      if (aggMode==='percent') data.forEach(d => d.display = (d.value/total)*100);
      else data.forEach(d => d.display = d.value);

      xScale.domain(data.map(d=> d.age));
      const yMax = d3.max(data, d => d.display) || 1;
      yScale.domain([0, yMax*1.08]).nice();
      color.domain(data.map(d=> d.age));

      // Bars
      const bars = g.selectAll('.bar-group').data(data, d => d.age)
          .join(
            enter => enter.append('g').attr('class','bar-group'),
            update => update,
            exit => exit.remove()
          );

      bars.selectAll('rect').data(d=> [d])
        .join('rect')
        .attr('class','bar')
        .attr('x', d=> xScale(d.age))
        .attr('width', xScale.bandwidth())
        .attr('fill', d=> d3.color(color(d.age)).copy({opacity:0.7}))
        .attr('stroke', d=> color(d.age))
        .attr('stroke-width', 2)
        .style('vector-effect','non-scaling-stroke')
        .attr('y', H).attr('height',0)
        .transition().duration(800)
        .attr('y', d=> yScale(d.display))
        .attr('height', d=> Math.max(1,H-yScale(d.display)));

      // Tooltip
      bars.selectAll('.bar')
        .on('mousemove', function(event,d){
          const v = (aggMode==='percent')? d3.format('.2f')(d.display)+'%' : d3.format(',')(Math.round(d.display));
          tooltip.style('display','block')
                 .html(`<strong>${d.age}</strong><br/>${v}`)
                 .style('left',(event.pageX+12)+'px')
                 .style('top',(event.pageY+12)+'px');
        })
        .on('mouseleave', ()=> tooltip.style('display','none'));

      // Axes
      xG.call(d3.axisBottom(xScale)).selectAll("text").style("text-anchor","middle");
      yG.call(d3.axisLeft(yScale).ticks(6).tickFormat(d => aggMode==='percent'? d+'%' : d3.format(',')(Math.round(d))));

      // Axis labels
      svg.selectAll('.axis-label').remove();
      svg.append('text').attr('class','axis-label').attr('x', margin.left+W/2).attr('y', fullH-8).attr('text-anchor','middle').attr('fill','#334').text('Age group');
      svg.append('text').attr('class','axis-label').attr('transform', `translate(14, ${margin.top+H/2}) rotate(-90)`).attr('text-anchor','middle').attr('fill','#334').text(aggMode==='percent'? 'Percent of fines':'Number of fines');

      // Summary
      svg.selectAll('.bc-summary-text').remove();
      const top = data[0] || {age:'-', display:0};
      const formattedValue = aggMode==='percent'? d3.format('.2f')(top.display)+'%' : d3.format(',')(Math.round(top.display));
      svg.append('text').attr('class','bc-summary-text').attr('x', margin.left+W).attr('y',15).attr('text-anchor','end').style('font-size','14px').style('fill','#213547').text(`Top group: ${top.age} — ${formattedValue}`);

      // Legend
      updateLegend(data);
    }

    function updateLegend(data){
      legendWrap.html('');
      const ageGroups = [...new Set(data.map(d=>d.age))];
      const legend = legendWrap.selectAll('.lp-leg').data(ageGroups).join('div').attr('class','lp-leg');
      legend.append('div').style('background', d=> color(d));
      legend.append('div').text(d=>d);
    }

  });
})();
