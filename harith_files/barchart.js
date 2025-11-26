// Bar chart for "Which age group receives the most fines"
// Expects: ./data/age group fines bar chart.csv  (fallback to underscore filenames handled)
(function(){
  document.addEventListener('DOMContentLoaded', async ()=> {
    if (typeof d3 === 'undefined') {
      console.error('D3 missing - include CDN');
      return;
    }

    // Try several common CSV filename variants (spaces vs underscores)
    const CSV_PATH = './data/agegroup_most_fines_barchart.csv';
    async function fetchCsv() {
      try {
        const r = await fetch(CSV_PATH);
        if (!r.ok) throw new Error('HTTP ' + r.status + ' ' + CSV_PATH);
        const txt = await r.text();
        return {txt, url:CSV_PATH};
      } catch(e) {
        throw new Error('Failed to load CSV: ' + CSV_PATH);
      }
    }

    // DOM nodes
    const container = d3.select('#barchart');
    const legendWrap = d3.select('#bc-legend');
    const panel = d3.select('#bc-panel');
    const jurSelect = d3.select('#bc-jur');
    const yearSelect = d3.select('#bc-year');
    const aggSelect = d3.select('#bc-agg');
    const resetBtn = d3.select('#bc-reset');

    // chart layout - align with jurisdiction chart (same max width and height)
    const bbox = container.node().getBoundingClientRect();
    // fullW capped to 1100 to match other chart, fallback to measured width or 800
    const fullW = Math.min(1100, Math.max(600, Math.round(bbox.width) || 800));
    const fullH = 300; // match jurisdiction chart height
    // same margins as jurisdiction chart for alignment
    const margin = {top:20, left:72, right:20, bottom:60};
    const W = fullW - margin.left - margin.right;
    const H = fullH - margin.top - margin.bottom;

    container.html('');
    const svg = container.append('svg')
      .attr('viewBox', `0 0 ${fullW} ${fullH}`)
      .attr('width','100%')
      .attr('height', fullH + 'px')
      .attr('preserveAspectRatio','xMidYMid meet')
      .style('display','block');
    const g = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`);
    const xG = g.append('g').attr('transform', `translate(0,${H})`).attr('class','x-axis');
    const yG = g.append('g').attr('class','y-axis');
    const tooltip = d3.select('body').append('div').attr('class','bc-tooltip').style('display','none');

    const xScale = d3.scaleBand().range([0, W]).padding(0.22);
    const yScale = d3.scaleLinear().range([H, 0]);
    // pastel palette to match the jurisdiction chart
    const color = d3.scaleOrdinal(['#8ecae6','#ffb703','#98d89f','#ef8a8a','#caa0ff','#ececec']);

    // data variables
    let raw, formatMode; // formatMode: 'wide' or 'long'
    // wide format: first column = age group, remaining columns are years or jurisdictions
    // long format: rows with columns: year, jurisdiction, age_group, count (or similar)

    try {
      const res = await fetchCsv();
      console.log('barchart: loaded CSV', res.url);
      if (!res.txt || res.txt.length < 10) {
        throw new Error('CSV file is empty or too short: ' + res.url);
      }
      raw = d3.csvParse(res.txt);
      if (!raw || !raw.columns || raw.columns.length < 1) {
        throw new Error('CSV parse failed or no columns found.');
      }
      console.log('barchart: parsed columns', raw.columns);
    } catch (e) {
      container.html(`<div style="padding:12px;color:#a00; font-size:1.1em;">${e.message}<br><br>Check that <code>data/agegroup_most_fines_barchart.csv</code> exists and is accessible.<br>See browser console for details.</div>`);
      console.error('Barchart error:', e);
      return;
    }

    // auto-detect structure
    const cols = raw.columns.map(c=>c.trim());
    // find likely age column name: common names
    const ageColCandidates = ['age_group','agegroup','age','Age','Age Group','Age_Group'];
    const normalizedCandidates = ageColCandidates.map(s => s.replace(/\s+|_/g,'').toLowerCase());
    const lowerCols = cols.map(c=>c.toLowerCase());
    let ageCol = cols.find(c => {
      const n = c.replace(/\s+|_/g,'').toLowerCase();
      return normalizedCandidates.includes(n);
    }) || cols[0];

    // detect long format: has columns 'year' and 'jurisdiction' and some count column
    const hasYearCol = lowerCols.includes('year') || lowerCols.some(c=> /^\d{4}$/.test(c)); // year header or numeric headers
    const hasJurCol = lowerCols.includes('jurisdiction') || lowerCols.includes('state') || lowerCols.includes('jur');

    if (hasYearCol && hasJurCol && raw.columns.includes(ageCol) && raw.columns.length >= 4) {
      formatMode = 'long';
    } else {
      // if many columns and first is age groups -> wide
      formatMode = 'wide';
    }

    // helper to populate controls and compute aggregated values
    let jurisdictions = ['All'], years = [];
    if (formatMode === 'wide') {
      // treat first column as age groups, other columns as either years or jurisdictions
      const ageKey = ageCol;
      const otherCols = cols.filter(c=> c !== ageKey);
      // determine whether otherCols are numeric (years)
      const numericHeader = otherCols.every(h => !isNaN(+h));
      if (numericHeader) {
        years = otherCols;
        jurisdictions = ['All'];
      } else {
        // treat otherCols as jurisdictions
        jurisdictions = ['All', ...otherCols];
        // attempt to extract year list from a 'year' column in the rows if present
        const rowYearCol = cols.find(c => c.toLowerCase()==='year');
        if (rowYearCol) years = Array.from(new Set(raw.map(r=>r[rowYearCol])));
      }
      // populate jurSelect and yearSelect
      jurSelect.selectAll('option').data(jurisdictions).join('option').attr('value', d=>d).text(d=>d);
      if (years.length) yearSelect.selectAll('option').data(['All', ...years]).join('option').attr('value', d=>d).text(d=>d);
      else yearSelect.selectAll('option').data(['All']).join('option').attr('value', d=>'All').text('All');
    } else {
      // long format: find exact column names
      const yearCol = cols.find(c => c.toLowerCase()==='year') || cols.find(c => /^\d{4}$/.test(c));
      const jurCol = cols.find(c => ['jurisdiction','state','jur'].includes(c.toLowerCase())) || cols[1];
      // get unique lists
      years = Array.from(new Set(raw.map(r=> r[yearCol] ))).sort();
      jurisdictions = ['All', ...Array.from(new Set(raw.map(r=> r[jurCol] )))];
      jurSelect.selectAll('option').data(jurisdictions).join('option').attr('value', d=>d).text(d=>d);
      yearSelect.selectAll('option').data(['All', ...years]).join('option').attr('value', d=>d).text(d=>d);
    }

    // initial draw
    draw();

    // interactions
    jurSelect.on('change', draw);
    yearSelect.on('change', draw);
    aggSelect.on('change', draw);
    resetBtn.on('click', ()=>{
      jurSelect.property('value', 'All');
      yearSelect.property('value', 'All');
      aggSelect.property('value', 'count');
      draw();
    });

    // ...existing code...
    function draw(){
      // compute totals per age group given filters
      let dataAgg = new Map(); // age->value
      if (formatMode === 'wide') {
        const ageKey = ageCol;
        const otherCols = cols.filter(c=> c !== ageKey);
        const selectedJur = jurSelect.property('value');
        const selectedYear = yearSelect.property('value');

        raw.forEach(row=>{
          const age = row[ageKey];
          let value = 0;
          if (selectedJur && selectedJur !== 'All') {
            // read from column named by selectedJur (if exists)
            value = + (row[selectedJur] || row[selectedJur.replace(/\s+/g,'_')] || 0);
          } else if (selectedYear && selectedYear !== 'All') {
            // if columns are years, take that column
            value = + (row[selectedYear] || 0);
          } else {
            // aggregate across otherCols
            value = otherCols.reduce((s,c) => s + (+row[c] || 0), 0);
          }
          dataAgg.set(age, (dataAgg.get(age) || 0) + value);
        });
      } else {
        // long format: find columns
        const yearCol = cols.find(c => c.toLowerCase()==='year') || cols.find(c => /^\d{4}$/.test(c));
        const jurCol = cols.find(c => ['jurisdiction','state','jur'].includes(c.toLowerCase())) || cols[1];
        // find count column (not year/jur/age)
        const possibleCount = cols.find(c => ![yearCol, jurCol, ageCol].includes(c));
        const countCol = possibleCount || cols[cols.length-1];

        const selJur = jurSelect.property('value');
        const selYear = yearSelect.property('value');

        raw.forEach(row=>{
          if (selJur !== 'All' && String(row[jurCol]) !== String(selJur)) return;
          if (selYear !== 'All' && String(row[yearCol]) !== String(selYear)) return;
          const age = row[ageCol];
          const val = + (row[countCol] || 0);
          dataAgg.set(age, (dataAgg.get(age) || 0) + val);
        });
      }

      // convert to array sorted descending
      const arr = Array.from(dataAgg.entries()).map(([k,v]) => ({age:k, value: v || 0}));
      arr.sort((a,b) => b.value - a.value);

      // if percent aggregation selected, convert
      const aggMode = aggSelect.property('value');
      let total = d3.sum(arr, d=> d.value) || 0;
      if (aggMode === 'percent' && total > 0) {
        arr.forEach(d => d.display = (d.value / total) * 100);
      } else {
        arr.forEach(d => d.display = d.value);
      }

      // set domains
      xScale.domain(arr.map(d=> d.age));
      const yMax = d3.max(arr, d=> d.display) || 1;
      yScale.domain([0, yMax * 1.08]).nice();

      // color domain
      color.domain(arr.map(d=> d.age));

      // clear previous
      g.selectAll('.bar-group').remove();

        // draw grid lines
        g.selectAll('.y-grid').remove();
        yG.call(d3.axisLeft(yScale).ticks(6).tickSize(-W).tickFormat(''));
        g.selectAll('.y-axis .tick line').attr('stroke','#e8e8e8').attr('stroke-width',1);

          // draw bars with a minimum visible pixel height for very small values
          const MIN_BAR_PX = Math.max(6, Math.round(H * 0.035)); // ensure tiny bars (like 0-16) remain visible
          const bars = g.selectAll('.bar-group').data(arr).enter().append('g').attr('class','bar-group');
          bars.append('rect')
            .attr('class','bar')
            .attr('x', d=> xScale(d.age))
            .attr('width', xScale.bandwidth())
            .attr('fill', d=> color(d.age))
            .attr('stroke', d=> color(d.age))
            .attr('stroke-width', 2)
            .attr('opacity', 0.6)
            .each(function(d){
              // compute true pixel height from scale
              const truePx = Math.max(1, Math.round(H - yScale(d.display)));
              const useH = truePx < MIN_BAR_PX ? MIN_BAR_PX : truePx;
              const y = truePx < MIN_BAR_PX ? (H - useH) : yScale(d.display);
              d3.select(this)
                .attr('y', y)
                .attr('height', useH);
            })
            .on('mousemove', function(event,d){
              const v = (aggMode === 'percent') ? d3.format('.2f')(d.display) + '%' : d3.format(',')(Math.round(d.display));
              tooltip.style('display','block').attr('class','bc-tooltip').html(
                `<div style='display:flex;align-items:center;gap:8px;'>`
                + `<div style='width:14px;height:14px;background:${color(d.age)};border-radius:3px;border:1px solid #ccc;opacity:0.8;'></div>`
                + `<span style='font-weight:700;font-size:1.02em;'>${d.age}</span>`
                + `</div>`
                + `<div style='margin-top:6px;font-size:0.98em;'>Total: <span style='font-weight:700;'>${v}</span></div>`
              )
              .style('left',(event.pageX+14)+'px').style('top',(event.pageY-8)+'px');
            })
            .on('mouseleave', ()=> tooltip.style('display','none'));

      // axis
      xG.call(d3.axisBottom(xScale)).selectAll("text")
          .attr("transform","rotate(0)")
        .style("text-anchor","middle")
        .style("font-size","0.95em");
      yG.call(d3.axisLeft(yScale).ticks(6).tickFormat(d => aggMode === 'percent' ? d + '%' : d3.format(',')(Math.round(d))));
      yG.selectAll('text').style('font-weight',700);

      // axis labels
      svg.selectAll('.axis-label').remove();
        // axis labels
        svg.selectAll('.axis-label').remove();
        svg.append('text').attr('class','axis-label').attr('x', margin.left + W/2).attr('y', fullH - 8).attr('text-anchor','middle').attr('fill','#334').style('font-size','1.3em').text('Age group');
        svg.append('text').attr('class','axis-label').attr('transform', `translate(14, ${margin.top + H/2}) rotate(-90)`).attr('text-anchor','middle').attr('fill','#334').style('font-size','1.3em').text(aggMode === 'percent' ? 'Percent of fines' : 'Number of fines');

        // legend above chart
        d3.select('#bc-legend').html('');
        const legend = d3.select('#bc-legend').selectAll('.bc-leg').data(arr).enter().append('div').attr('class','bc-leg')
          .style('display','inline-flex').style('align-items','center').style('gap','8px').style('margin-right','10px');
        legend.append('div').style('width','18px').style('height','12px').style('background', d=> color(d.age)).style('border-radius','2px').style('border','1px solid #ccc').style('opacity',0.6);
        legend.append('div').text(d => d.age).style('font-size','15px').style('font-weight','600');

      // compact: removed right-side 'Top group' summary to keep layout tidy
    }

  }); // DOMContentLoaded
})();