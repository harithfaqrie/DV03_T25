// Bar chart for "Which age group receives the most fines"
// Expects: ./data/age group fines bar chart.csv  (fallback to underscore filenames handled)
(function(){
  document.addEventListener('DOMContentLoaded', async ()=> {
    if (typeof d3 === 'undefined') {
      console.error('D3 missing - include CDN');
      return;
    }

    const PATH = './data/age group fines bar chart.csv';
    const FALLBACK = './data/age_group_fines_bar_chart.csv';
    async function fetchCsv(path) {
      const tries = [path, encodeURI(path), FALLBACK];
      for (const u of tries) {
        try {
          const r = await fetch(u);
          if (!r.ok) throw new Error('HTTP ' + r.status + ' ' + u);
          const txt = await r.text();
          return {txt, url:u};
        } catch(e) { /* try next */ }
      }
      throw new Error('Failed to load CSV: ' + path);
    }

    // DOM nodes
    const container = d3.select('#barchart');
    const jurSelect = d3.select('#bc-jur');
    const yearSelect = d3.select('#bc-year');
    const aggSelect = d3.select('#bc-agg');
    const resetBtn = d3.select('#bc-reset');

    // chart layout
    const fullW = 980, fullH = 420;
    const margin = {top: 20, right: 14, bottom: 60, left: 84};
    const W = fullW - margin.left - margin.right;
    const H = fullH - margin.top - margin.bottom;

    container.html('');
    const svg = container.append('svg').attr('viewBox', `0 0 ${fullW} ${fullH}`).attr('width','100%');
    const g = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`);
    const xG = g.append('g').attr('transform', `translate(0,${H})`);
    const yG = g.append('g');
    const tooltip = d3.select('body').append('div').attr('class','tooltip').style('display','none');

    const xScale = d3.scaleBand().range([0, W]).padding(0.22);
    const yScale = d3.scaleLinear().range([H, 0]);
    const color = d3.scaleOrdinal(['#1f77b4','#ff7f0e','#2ca02c','#d62728','#9467bd','#8c564b']);

    // data variables
    let raw, formatMode; // formatMode: 'wide' or 'long'
    // wide format: first column = age group, remaining columns are years or jurisdictions
    // long format: rows with columns: year, jurisdiction, age_group, count (or similar)

    try {
      const res = await fetchCsv(PATH);
      raw = d3.csvParse(res.txt);
    } catch (e) {
      container.html(`<div style="padding:12px;color:#a00;">${e.message}</div>`);
      console.error(e);
      return;
    }

    // auto-detect structure
    const cols = raw.columns.map(c=>c.trim());
    // find likely age column name: common names
    const ageColCandidates = ['age_group','agegroup','age','Age','Age Group','Age_Group'];
    const lowerCols = cols.map(c=>c.toLowerCase());
    let ageCol = cols.find(c=> ageColCandidates.includes(c.replace(/\s+/g,'').toLowerCase())) || cols[0];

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

      // draw bars
      const bars = g.selectAll('.bar-group').data(arr).enter().append('g').attr('class','bar-group');
      bars.append('rect')
        .attr('class','bar')
        .attr('x', d=> xScale(d.age))
        .attr('y', d=> yScale(d.display))
        .attr('width', xScale.bandwidth())
        .attr('height', d=> Math.max(1, H - yScale(d.display)))
        .attr('fill', d=> color(d.age))
        .on('mousemove', function(event,d){
          const v = (aggMode === 'percent') ? d3.format('.2f')(d.display) + '%' : d3.format(',')(Math.round(d.display));
          tooltip.style('display','block').html(`<strong>${d.age}</strong><br/>${v}`)
            .style('left',(event.pageX+12)+'px').style('top',(event.pageY+12)+'px');
        })
        .on('mouseleave', ()=> tooltip.style('display','none'));

      // axis
      xG.call(d3.axisBottom(xScale)).selectAll("text").attr("transform","rotate(-20)").style("text-anchor","end");
      yG.call(d3.axisLeft(yScale).ticks(6).tickFormat(d => aggMode === 'percent' ? d + '%' : d3.format(',')(Math.round(d))));

      // axis labels
      svg.selectAll('.axis-label').remove();
      svg.append('text').attr('class','axis-label').attr('x', margin.left + W/2).attr('y', fullH - 8).attr('text-anchor','middle').attr('fill','#334').text('Age group');
      svg.append('text').attr('class','axis-label').attr('transform', `translate(14, ${margin.top + H/2}) rotate(-90)`).attr('text-anchor','middle').attr('fill','#334').text(aggMode === 'percent' ? 'Percent of fines' : 'Number of fines');

      // small summary above chart: top age group
      container.selectAll('.bc-summary').remove();
      const top = arr[0] || {age:'-', value:0};
      const summary = `Top group: ${top.age} — ${aggMode==='percent' ? d3.format('.2f')(top.display)+'%' : d3.format(',')(Math.round(top.display))}`;
      container.append('div').attr('class','bc-summary').style('margin-top','8px').style('color','#213547').text(summary);
    }

  }); // DOMContentLoaded
})();