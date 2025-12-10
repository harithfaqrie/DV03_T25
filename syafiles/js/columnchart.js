// Column chart repurposed to show Younger vs Older fines per jurisdiction
(function () {
  const run = async () => {
    if (typeof d3 === "undefined") {
      console.error("D3 missing");
      return;
    }

    const DATA_PATH = "./data/comparison_young_older.csv";

    const container = d3.select("#columnchart");
    const legendWrap = d3.select("#col-legend");
    const summaryWrap = d3.select("#col-summary");

    // ensure controls container
    let controls = d3.select("#col-controls");
    if (controls.empty()) {
      const card = d3.select(".chart-card");
      if (!card.empty()) card.append("div").attr("id", "col-controls").style("margin-bottom", "12px");
      controls = d3.select("#col-controls");
    }

    // Chart size + spacing fix
    const fullW = 1100,
      fullH = 520;
    const margin = { top: 20, right: 20, bottom: 90, left: 110 }; 
    const W = fullW - margin.left - margin.right;
    const H = fullH - margin.top - margin.bottom;

    container.html("Loading chart...");

    // Load dataset
    let raw;
    try {
      const res = await fetch(DATA_PATH);
      if (!res.ok) throw new Error(res.status + " " + res.statusText);
      raw = d3.csvParse(await res.text());
    } catch (err) {
      container.html(`<div style="padding:12px;color:#a00;">Failed to load ${DATA_PATH}: ${err.message}</div>`);
      return;
    }

    // detect columns
    const cols = raw.columns.map((c) => c.trim());
    const low = cols.map((c) => c.toLowerCase());
    function findCol(regex) {
      const i = low.findIndex((c) => regex.test(c));
      return i >= 0 ? cols[i] : null;
    }

    const youngCol = findCol(/young/) || cols.find((c) => /young/i.test(c));
    const olderCol = findCol(/older|over/) || cols.find((c) => /older/i.test(c));
    const otherCol = findCol(/other/);

    if (!youngCol || !olderCol) {
      container.html(`<div style="padding:12px;color:#a00;">Missing young/older columns in dataset.</div>`);
      return;
    }

    // prepare cleaned data
    const data = raw.map((r) => ({
      jurisdiction: r[cols[0]],
      Young: +r[youngCol] || 0,
      Older: +r[olderCol] || 0,
      Other: otherCol ? +r[otherCol] || 0 : 0,
    }));

    const groups = ["Older", "Young"];
    const labelMap = { Young: "Younger", Older: "Older" };

    const palette = {
      Young: "#e91e63",
      Older: "#1f77b4",
    };

    // ---------- SVG ----------
    container.html("");
    const svg = container
      .append("svg")
      .attr("viewBox", `0 0 ${fullW} ${fullH}`)
      .attr("width", "100%")
      .attr("height", fullH);

    const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

    // ---------- SCALES ----------
    const x0 = d3.scaleBand().range([0, W]).padding(0.06);
    const y = d3.scaleLinear().range([H, 0]).nice();

    x0.domain(data.map((d) => d.jurisdiction));
    y.domain([0, d3.max(data, (d) => d.Young + d.Older) || 1]).nice();

    // ---------- AXES ----------
    const xG = g.append("g").attr("transform", `translate(0,${H})`).attr("class", "x-axis");
    const yG = g.append("g").attr("class", "y-axis");
    const grid = g.append("g").attr("class", "y-grid");

    grid.call(d3.axisLeft(y).ticks(6).tickSize(-W).tickFormat(""));
    grid.selectAll("line").attr("stroke", "#edf2f8");
    grid.selectAll("path").remove();

    xG.call(d3.axisBottom(x0))
      .selectAll("text")
      .attr("transform", "rotate(-25)")
      .style("text-anchor", "end")
      .style("font-weight", "700");

    yG.call(d3.axisLeft(y).ticks(6).tickFormat(d3.format(",")))
      .selectAll("text")
      .style("font-weight", "700")
      .style("fill", "#0f172a")
      .style("font-size", "13px");

    yG.selectAll("path").attr("stroke", "#334155").attr("stroke-width", 1.2);
    yG.selectAll("line").attr("stroke", "#94a3b8");

    // ---------- AXIS LABELS ----------
    g.append("text")
      .attr("class", "axis-label x-label")
      .attr("x", W / 2)
      .attr("y", H + 56)
      .attr("text-anchor", "middle")
      .attr("font-weight", 700)
      .text("Jurisdictions");

    g.append("text")
      .attr("class", "axis-label y-label")
      .attr("transform", "rotate(-90)")
      .attr("x", -H / 2)
      .attr("y", -80) // ← more spacing for visibility
      .attr("text-anchor", "middle")
      .attr("font-weight", 800)
      .attr("font-size", 15)
      .attr("fill", "#0f172a")
      .text("Fines");

    const tooltip = d3.select("body").append("div").attr("class", "lp-tooltip").style("display", "none");

    // ---------- SUMMARY PANEL ----------
    function updateSummary(displayData) {
      const fmt = d3.format(",");
      const young = d3.sum(displayData, (d) => d.Young);
      const older = d3.sum(displayData, (d) => d.Older);
      const total = young + older;

      summaryWrap.html(`
        <div class="lp-summary-inner">
          <div class="lp-total">
            <div class="lp-total-number">${fmt(total)}</div>
            <div class="lp-total-label">Total fines (all groups)</div>
          </div>
          <div class="lp-stats" style="display:flex;gap:12px;margin-left:18px;">
            <div class="lp-stat-card">
              <div class="lp-stat-num" style="font-weight:800;color:${palette.Young};">${fmt(young)}</div>
              <div class="lp-stat-label">Younger</div>
            </div>
            <div class="lp-stat-card">
              <div class="lp-stat-num" style="font-weight:800;color:${palette.Older};">${fmt(older)}</div>
              <div class="lp-stat-label">Older</div>
            </div>
          </div>
        </div>
      `);
    }

    // ---------- RENDER STACKED COLUMNS ----------
    function drawStack(displayData) {
      x0.domain(displayData.map((d) => d.jurisdiction));

      const stacked = d3.stack().keys(groups)(displayData);

      y.domain([0, d3.max(displayData, (d) => d.Young + d.Older)]).nice();

      xG.call(d3.axisBottom(x0))
        .selectAll("text")
        .attr("transform", "rotate(-25)")
        .style("text-anchor", "end");

      yG.call(d3.axisLeft(y).ticks(6).tickFormat(d3.format(",")));

      g.selectAll(".serie").remove();

      const seriesG = g
        .selectAll(".serie")
        .data(stacked)
        .enter()
        .append("g")
        .attr("class", "serie")
        .attr("fill", (d) => palette[d.key]);

      seriesG
        .selectAll("rect")
        .data((d) =>
          d.map((seg, i) => ({
            seg,
            i,
            key: d.key,
            jurisdiction: displayData[i].jurisdiction,
          }))
        )
        .enter()
        .append("rect")
        .attr("x", (d) => x0(d.jurisdiction))
        .attr("y", (d) => y(0))
        .attr("width", x0.bandwidth())
        .attr("height", 0)
        .attr("rx", 3)
        .attr("stroke", "#fff")
        .attr("stroke-width", 1)
        .on("mousemove", (event, d) => {
          const val = d.seg[1] - d.seg[0];
          tooltip
            .style("display", "block")
            .html(
              `<strong>${d.jurisdiction}</strong><br/>${
                labelMap[d.key]
              }: ${d3.format(",")(val)}`
            )
            .style("left", event.pageX + 12 + "px")
            .style("top", event.pageY + 8 + "px");
        })
        .on("mouseleave", () => tooltip.style("display", "none"))
        .transition()
        .duration(700)
        .attr("y", (d) => y(d.seg[1]))
        .attr("height", (d) => Math.max(0, y(d.seg[0]) - y(d.seg[1])));

      updateSummary(displayData);
    }

    // ---------- LEGEND ----------
    legendWrap.html("");
    legendWrap
      .selectAll(".lg")
      .data(groups)
      .enter()
      .append("div")
      .attr("class", "lg")
      .style("display", "inline-flex")
      .style("align-items", "center")
      .style("gap", "8px")
      .style("margin-right", "12px")
      .style("cursor", "pointer")
      .on("click", function (event, d) {
        const isInactive = d3.select(this).classed("inactive");
        d3.select(this).classed("inactive", !isInactive).style("opacity", isInactive ? 1 : 0.3);

        g.selectAll(".serie")
          .filter((s) => s.key === d)
          .transition()
          .style("opacity", isInactive ? 1 : 0.12);
      })
      .each(function (d) {
        d3.select(this)
          .append("div")
          .style("width", "18px")
          .style("height", "12px")
          .style("background", palette[d])
          .style("border-radius", "3px");

        d3.select(this)
          .append("div")
          .text(labelMap[d])
          .style("font-size", "12px")
          .style("font-weight", "700");
      });

    // initial full draw
    drawStack(data);

    // ---------- FILTER CONTROLS ----------
    controls.html("");
    controls.style("display", "flex").style("gap", "12px").style("align-items", "center");

    controls.append("label").style("font-weight", "700").text("Jurisdiction:");

    const jurSel = controls.append("select").attr("id", "col-jur").style("padding", "8px").style("border-radius", "6px");

    jurSel.append("option").attr("value", "All").text("All");

    data.forEach((d) => {
      jurSel.append("option").attr("value", d.jurisdiction).text(d.jurisdiction);
    });

    jurSel.on("change", function () {
      const val = this.value;
      drawStack(val === "All" ? data : data.filter((d) => d.jurisdiction === val));
    });

    controls
      .append("button")
      .attr("class", "reset-btn")
      .text("Reset View")
      .on("click", () => {
        d3.select("#col-jur").property("value", "All");
        drawStack(data);
      });

  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", run);
  else run();
})();
