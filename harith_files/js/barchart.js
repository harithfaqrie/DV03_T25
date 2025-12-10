/* =========================================================================
   BAR CHART JS — MERGED (AGE GROUP + JURISDICTION)
   ========================================================================= */

(function () {
  const run = async () => {
    if (typeof d3 === "undefined") {
      console.error("D3 missing");
      return;
    }

    // --- common settings
    const fullW = 1100; 
    const fullH = 480;
    const margin = { top: 40, right: 40, bottom: 80, left: 90 };
    const W = fullW - margin.left - margin.right;
    const H = fullH - margin.top - margin.bottom;

    const fmt = d3.format(",");

    // shared tooltip
    const tooltip = d3.select("body")
      .append("div")
      .attr("class", "lp-tooltip")
      .style("display", "none");

    /* ===========================
       CHART 1 — AGE GROUP (VERTICAL)
       =========================== */
    const AGE_DATA_PATH = "./data/agegroup_most_fines.csv";
    const ageContainer = d3.select("#barchart");
    const ageLegendWrap = d3.select("#bar-legend");
    const ageSummary = d3.select("#bar-summary");
    let ageControls = d3.select("#bar-controls");

    ageContainer.html("Loading chart…");

    let ageRaw = [];
    try {
      const res = await fetch(AGE_DATA_PATH);
      ageRaw = d3.csvParse(await res.text());
    } catch (err) {
      ageContainer.html(`<div style="padding:12px;color:#a00;">Failed to load dataset: ${err && err.message ? err.message : 'error'}</div>`);
      return;
    }

    // detect columns
    const AGE_COL = ageRaw.columns[0];
    const METHOD_COL = ageRaw.columns[1];
    const FINE_COL = ageRaw.columns[2];

    const ageGroups = ["0-16", "17-25", "26-39", "40-64", "65 and over"];
    const allMethods = Array.from(new Set(ageRaw.map(d => d[METHOD_COL]).filter(Boolean)));

    // aggregate fines per age group per method
    const finesByGroup = {};
    ageRaw.forEach(r => {
      const g = r[AGE_COL];
      const m = r[METHOD_COL];
      const v = +String(r[FINE_COL]).replace(/[^0-9.\-]/g, "") || 0;
      if (!finesByGroup[g]) finesByGroup[g] = {};
      if (!finesByGroup[g][m]) finesByGroup[g][m] = 0;
      finesByGroup[g][m] += v;
    });

    const colorAge = {
      "0-16": "#1f77b4",
      "17-25": "#e2e24aff",
      "26-39": "#7b68ee",
      "40-64": "#ff69b4",
      "65 and over": "#ff8c00"
    };

    function getAgeData(method) {
      return ageGroups.map(g => ({
        ageGroup: g,
        total: method === "All" ? (Object.values(finesByGroup[g] || {}).reduce((a, b) => a + b, 0) || 0) : (finesByGroup[g]?.[method] || 0)
      }));
    }

    function updateAgeSummary(data, method) {
  const total = d3.sum(data, d => d.total);
  const top = data.slice().sort((a, b) => b.total - a.total)[0] || { ageGroup: "-", total: 0 };

  d3.select("#bar-summary").html(`
    <div style="display:flex; gap:40px; justify-content:center; align-items:center;">

      <div style="text-align:center;">
        <div style="font-size:34px; font-weight:800; color:#0b2440;">
          ${fmt(total)}
        </div>
        <div style="font-size:14px; color:#475569; font-weight:600;">
          Total fines
        </div>
      </div>

      <div style="text-align:center;">
        <div style="font-size:20px; font-weight:800; color:#2563eb;">
          ${top.ageGroup} (${fmt(top.total)} fines)
        </div>
        <div style="font-size:14px; color:#475569; font-weight:600;">
          Highest age group
        </div>
      </div>

    </div>
  `);
}


    function drawAgeChart(data, method = "All") {
      ageContainer.html(""); // clear

      // wrapper ensures dashed box does not create nested dashed area
      const svg = ageContainer.append("svg")
        .attr("viewBox", `0 0 ${fullW} ${fullH}`)
        .attr("preserveAspectRatio", "xMidYMid meet")
        .style("width", "100%")
        .style("height", "auto");

      const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

      // scales
      const x = d3.scaleBand().domain(data.map(d=>d.ageGroup)).range([0, W]).padding(0.25);
      const yMax = d3.max(data, d=>d.total) || 1;
      const y = d3.scaleLinear().domain([0, yMax]).nice().range([H, 0]);

      // grid + axes
      const yAxis = d3.axisLeft(y).ticks(6).tickFormat(d3.format(","));
      g.append("g").attr("class","y-axis").call(yAxis);

      const xAxis = d3.axisBottom(x);
      g.append("g")
        .attr("transform", `translate(0,${H})`)
        .attr("class","x-axis")
        .call(xAxis)
        .selectAll("text")
        .attr("transform","rotate(-20)")
        .style("text-anchor","end");

      // axis labels (positioned inside the card close to chart)
      svg.append("text")
        .attr("class","axis-label")
        .attr("x", margin.left + W/2)
        .attr("y", margin.top + H + 48)
        .attr("text-anchor","middle")
        .text("Age Groups");

      svg.append("text")
        .attr("class","axis-label")
        .attr("transform", `translate(${margin.left - 58}, ${margin.top + H/2}) rotate(-90)`)
        .attr("text-anchor","middle")
        .text("Fines");

      // bars
      g.selectAll(".bar")
        .data(data)
        .enter()
        .append("rect")
        .attr("class","bar")
        .attr("x", d=>x(d.ageGroup))
        .attr("y", d=>y(d.total))
        .attr("width", x.bandwidth())
        .attr("height", d=>Math.max(0, H - y(d.total)))
        .attr("rx", 4)
        .attr("fill", d=> colorAge[d.ageGroup])
        .on("mousemove", (event,d) => {
          tooltip.style("display","block")
            .html(`<strong>${d.ageGroup}</strong><br>${method}<br>Fines: ${fmt(d.total)}`)
            .style("left", (event.pageX + 12) + "px")
            .style("top", (event.pageY + 8) + "px");
        })
        .on("mouseleave", () => tooltip.style("display","none"));

      updateAgeSummary(data, method);
    }

    // controls
    ageControls.html("");
    ageControls.append("label").text("Detection Method:").style("font-weight","700");
    const methodSel = ageControls.append("select").attr("id","age-method");
    methodSel.append("option").attr("value","All").text("All");
    allMethods.forEach(m => methodSel.append("option").attr("value",m).text(m));

    ageControls.append("button").attr("class","reset-btn").text("Reset View").on("click", ()=>{
      methodSel.property("value","All");
      drawAgeChart(getAgeData("All"), "All");
    });

    methodSel.on("change", function(){
      const m = this.value;
      drawAgeChart(getAgeData(m), m);
    });

    // legend
    ageLegendWrap.html("");
    const ageLegendItems = ageLegendWrap.selectAll(".lg")
      .data(ageGroups)
      .enter()
      .append("div")
      .attr("class","lg");
    ageLegendItems.append("div").style("width","18px").style("height","12px")
      .style("border-radius","3px").style("background", d=>colorAge[d]);
    ageLegendItems.append("span").text(d=>d).style("font-weight","700");

    // initial draw
    drawAgeChart(getAgeData("All"), "All");


    /* ===========================
       CHART 2 — JURISDICTION (HORIZONTAL)
       =========================== */
    const JUR_PATH = "./data/jurisdiction_highest_fines.csv";
    const jurContainer = d3.select("#barchart2");
    const jurLegendWrap = d3.select("#bar2-legend");
    const jurSummary = d3.select("#bar2-summary");
    let jurControls = d3.select("#bar2-controls");
    jurContainer.html("Loading…");

    let jurRaw = [];
    try {
      jurRaw = d3.csvParse(await (await fetch(JUR_PATH)).text());
    } catch (err) {
      jurContainer.html(`<div style="padding:12px;color:#a00;">Failed to load dataset</div>`);
      return;
    }

    const JUR_COL = jurRaw.columns[0];
    const TOTAL_COL = jurRaw.columns[1];

    let jurData = jurRaw.map(r => ({
      jurisdiction: r[JUR_COL],
      total: +String(r[TOTAL_COL]).replace(/[^0-9.\-]/g,"") || 0
    }));

    // default color map (falls back to single color if missing)
    const colorJur = {
      "NSW": "#1f77b4",
      "QLD": "#7b68ee",
      "VIC": "#dde24aff",
      "ACT": "#d62728",
      "SA": "#ff8c00",
      "WA": "#ff69b4",
      "TAS": "#2ca02c",
      "NT": "#9467bd"
    };

    function updateJurSummary(data) {
  const total = d3.sum(data, d => d.total);
  const top = data.slice().sort((a, b) => b.total - a.total)[0] || { jurisdiction: "-", total: 0 };

  d3.select("#bar2-summary").html(`
    <div style="display:flex; gap:40px; justify-content:center; align-items:center;">

      <div style="text-align:center;">
        <div style="font-size:34px; font-weight:800; color:#0b2440;">
          ${fmt(total)}
        </div>
        <div style="font-size:14px; color:#475569; font-weight:600;">
          Total fines
        </div>
      </div>

      <div style="text-align:center;">
        <div style="font-size:20px; font-weight:800; color:#2563eb;">
          ${top.jurisdiction} (${fmt(top.total)} fines)
        </div>
        <div style="font-size:14px; color:#475569; font-weight:600;">
          Highest jurisdiction
        </div>
      </div>

    </div>
  `);
}

    function drawJurChart(data) {
      jurContainer.html("");

      const svg = jurContainer.append("svg")
        .attr("viewBox", `0 0 ${fullW} ${fullH}`)
        .attr("preserveAspectRatio", "xMidYMid meet")
        .style("width","100%").style("height","auto");

      const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

      const xMax = d3.max(data, d=>d.total) || 1;
      const x = d3.scaleLinear().domain([0, xMax]).nice().range([0, W]);
      const y = d3.scaleBand().domain(data.map(d=>d.jurisdiction)).range([0, H]).padding(0.2);

      // y axis (left)
      g.append("g").call(d3.axisLeft(y).tickSize(0)).selectAll("text").style("font-weight","700");

      // x axis bottom
      g.append("g").attr("transform", `translate(0,${H})`).call(d3.axisBottom(x).ticks(6).tickFormat(d3.format(",")));

      // axis labels inside chart
      svg.append("text")
        .attr("transform", `translate(${margin.left - 58}, ${margin.top + H/2}) rotate(-90)`)
        .attr("text-anchor","middle")
        .attr("class","axis-label")
        .text("Jurisdictions");

      svg.append("text")
        .attr("x", margin.left + W/2)
        .attr("y", margin.top + H + 48)
        .attr("text-anchor","middle")
        .attr("class","axis-label")
        .text("Fines");

      // bars
      g.selectAll(".bar")
        .data(data)
        .enter()
        .append("rect")
        .attr("class","bar")
        .attr("y", d=>y(d.jurisdiction))
        .attr("x", 0)
        .attr("height", y.bandwidth())
        .attr("width", d=> x(d.total))
        .attr("rx", 4)
        .attr("fill", d => colorJur[d.jurisdiction] || "#1f77b4")
        .on("mousemove", (event,d) => {
          tooltip.style("display","block")
            .html(`<strong>${d.jurisdiction}</strong><br>Fines: ${fmt(d.total)}`)
            .style("left",(event.pageX + 12) + "px")
            .style("top",(event.pageY + 8) + "px");
        })
        .on("mouseleave", () => tooltip.style("display","none"));

      updateJurSummary(data);
    }

    // controls for jurisdiction chart
    jurControls.html("");
    jurControls.append("label").text("Sort by:").style("font-weight","700");
    const sortSel = jurControls.append("select").attr("id","jur-sort");
    sortSel.append("option").attr("value","desc").text("Highest → Lowest");
    sortSel.append("option").attr("value","asc").text("Lowest → Highest");
    sortSel.append("option").attr("value","alpha").text("Alphabetical");

    jurControls.append("label").text("Jurisdiction:").style("font-weight","700");
    const jurSel = jurControls.append("select").attr("id","bar2-jurisdiction");
    jurSel.append("option").attr("value","All").text("All");
    jurData.forEach(d=> jurSel.append("option").attr("value", d.jurisdiction).text(d.jurisdiction));

    jurControls.append("button").attr("class","reset-btn").text("Reset View").on("click", ()=>{
      sortSel.property("value","desc");
      jurSel.property("value","All");
      drawJurChart(jurData.slice().sort((a,b)=>b.total-a.total));
    });

    sortSel.on("change", function(){
      let sorted = jurData.slice();
      if (this.value === "asc") sorted.sort((a,b)=>a.total-b.total);
      else if (this.value === "alpha") sorted.sort((a,b)=>a.jurisdiction.localeCompare(b.jurisdiction));
      else sorted.sort((a,b)=>b.total-a.total);

      const selected = jurSel.property("value");
      const filtered = selected === "All" ? sorted : sorted.filter(d=>d.jurisdiction === selected);
      drawJurChart(filtered);
    });

    jurSel.on("change", function(){
      const selected = this.value;
      let sorted = jurData.slice().sort((a,b)=>b.total-a.total);
      const filtered = selected === "All" ? sorted : sorted.filter(d=>d.jurisdiction === selected);
      drawJurChart(filtered);
    });

    // legend for jurisdiction
    jurLegendWrap.html("");
    jurLegendWrap.selectAll(".lg")
      .data(jurData)
      .enter()
      .append("div")
      .attr("class","lg")
      .each(function(d){
        d3.select(this).append("div").style("width","18px").style("height","12px").style("border-radius","3px")
          .style("background", colorJur[d.jurisdiction] || "#1f77b4");
        d3.select(this).append("span").text(d.jurisdiction).style("font-weight","700");
      });

    // initial draw (sorted desc)
    drawJurChart(jurData.slice().sort((a,b)=>b.total-a.total));

  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", run);
  else run();
})();


    


