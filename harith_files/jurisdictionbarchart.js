// --------------------------------------------
// SECOND BAR CHART — Jurisdiction Highest Fines
// --------------------------------------------
(function(){
  document.addEventListener("DOMContentLoaded", async () => {
    if(typeof d3==='undefined'){ console.error('D3 missing'); return; }

    const CSV_PATH = "./data/jurisdiction_highest_fines.csv";
    const container = d3.select("#jurisdictionbarchart");
    const legendWrap = d3.select("#jbc-legend");

    const fullW = 980, fullH = 420;
    const margin = { top: 40, right: 14, bottom: 80, left: 84 };
    const W = fullW - margin.left - margin.right;
    const H = fullH - margin.top - margin.bottom;

    container.html('');
    const svg = container.append("svg").attr("viewBox", `0 0 ${fullW} ${fullH}`).attr("width","100%");
    const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);
    const xG = g.append("g").attr("transform", `translate(0,${H})`);
    const yG = g.append("g");

    const tooltip = d3.select("body").append("div").attr("class","lp-tooltip").style("display","none");
    const xScale = d3.scaleBand().range([0,W]).padding(0.22);
    const yScale = d3.scaleLinear().range([H,0]);
    const color = d3.scaleOrdinal(d3.schemeCategory10);

    let data;
    try {
      const res = await fetch(CSV_PATH);
      if(!res.ok) throw new Error("CSV load failed: "+CSV_PATH);
      const txt = await res.text();
      data = d3.csvParse(txt, d=>({
        jur: d["JURISDICTION"],
        value: +d["Sum(FINES)"] || 0
      }));
    } catch(err){
      container.html(`<div style="padding:12px;color:#a00;">${err.message}</div>`);
      console.error(err);
      return;
    }

    let aggMode = 'count';

    // Listen to aggregate changes from first chart
    document.addEventListener('aggChange', (e)=> { aggMode = e.detail.mode; draw(); });

    draw();

    function draw(){
      data.sort((a,b)=> b.value - a.value);
      let displayData = [...data];
      const total = d3.sum(displayData, d=>d.value) || 1;
      if(aggMode==='percent') displayData.forEach(d=> d.display = (d.value/total)*100);
      else displayData.forEach(d=> d.display = d.value);

      xScale.domain(displayData.map(d=>d.jur));
      const yMax = d3.max(displayData, d=>d.display)||1;
      yScale.domain([0,yMax*1.08]).nice();
      color.domain(displayData.map(d=>d.jur));

      const bars = g.selectAll(".bar-group").data(displayData, d=>d.jur)
        .join(
          enter=>enter.append("g").attr("class","bar-group"),
          update=>update,
          exit=>exit.remove()
        );

      bars.selectAll("rect").data(d=>[d])
        .join("rect")
        .attr("class","bar")
        .attr("x", d=> xScale(d.jur))
        .attr("width", xScale.bandwidth())
        .attr("fill", d=> d3.color(color(d.jur)).copy({opacity:0.7}))
        .attr("stroke", d=> color(d.jur))
        .attr("stroke-width", 2)
        .style("vector-effect","non-scaling-stroke")
        .attr("y", H).attr("height",0)
        .transition().duration(800)
        .attr("y", d=> yScale(d.display))
        .attr("height", d=> Math.max(1,H-yScale(d.display)));

      bars.selectAll(".bar")
        .on("mousemove", function(event,d){
          const v = aggMode==='percent'? d3.format('.2f')(d.display)+'%' : d3.format(',')(Math.round(d.display));
          tooltip.style("display","block").html(`<strong>${d.jur}</strong><br/>${v}`)
                 .style("left",(event.pageX+12)+"px")
                 .style("top",(event.pageY+12)+"px");
        })
        .on("mouseleave", ()=> tooltip.style("display","none"));

      xG.call(d3.axisBottom(xScale)).selectAll("text").style("text-anchor","middle");
      yG.call(d3.axisLeft(yScale).ticks(6).tickFormat(d => aggMode==='percent'? d+'%' : d3.format(',')(Math.round(d))));

      svg.selectAll(".axis-label").remove();
      svg.append("text").attr("class","axis-label").attr("x", margin.left+W/2).attr("y", fullH-8).attr("text-anchor","middle").attr("fill","#334").text("Jurisdiction");
      svg.append("text").attr("class","axis-label").attr("transform", `translate(14,${margin.top+H/2}) rotate(-90)`).attr("text-anchor","middle").attr("fill","#334").text(aggMode==='percent'? 'Percent of fines':'Number of fines');

      svg.selectAll(".jbc-summary-text").remove();
      const top = displayData[0];
      const topValue = aggMode==='percent'? d3.format('.2f')(top.display)+'%' : d3.format(',')(Math.round(top.display));
      svg.append("text").attr("class","jbc-summary-text").attr("x", margin.left+W).attr("y", 15).attr("text-anchor","end").style("font-size","14px").style("fill","#213547").text(`Top: ${top.jur} — ${topValue}`);

      // Legend
      updateLegend(displayData);
    }

  function updateLegend(data){
  legendWrap.html('');  // clear previous legend
  // Get unique jurisdictions
  const jurList = [...new Set(data.map(d => d.jur))];

  const legend = legendWrap.selectAll('.lp-leg')
    .data(jurList)
    .join('div')
    .attr('class','lp-leg');

  // Colored swatch
  legend.append('div')
    .attr('class','lp-leg-swatch')
    .style('background', d => color(d));

  // Label
  legend.append('div')
    .attr('class','lp-leg-label')
    .text(d => d);
}

  });
})();
