// Horizontal bar chart showing fines by jurisdiction with filtering
(function () {
  const run = async () => {
    if (typeof d3 === "undefined") {
      console.error("D3 missing");
      return;
    }

    const DATA_PATH = "./data/jurisdiction_highest_fcines.csv";

    const container = d3.select("#barchart2");
    const legendWrap = d3.select("#bar2-legend");
    const summaryWrap = d3.select("#bar2-summary");

    // ensure controls container
    let controls = d3.select("#bar2-controls");
    if (controls.empty()) {
      const card = d3.select(".chart-card");
      if (!card.empty()) card.append("div").attr("id", "bar2-controls").style("margin-bottom", "12px");
      controls = d3.select("#bar2-controls");
    }

    // Chart size + spacing fix
    const fullW = 1100,
      fullH = 520;
    const margin = { top: 20, right: 20, bottom: 70, left: 140 }; 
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

    // Detect columns
    const cols = raw.columns.map((c) => c.trim());
    const jurisdictionCol = cols[0]; // "JURISDICTION"
    const finesCol = cols[1]; // "Sum(FINES)"

    // Create data structure sorted by fines descending
    const data = raw
      .map((row) => ({
        jurisdiction: row[jurisdictionCol],
        total: +row[finesCol] || 0,
      }))
      .sort((a, b) => b.total - a.total);

    // Color palette for jurisdictions
    const colorMap = {
      "NSW": "#1f77b4",
      "VIC": "#4a90e2",
      "QLD": "#7b68ee",
      "WA": "#ff69b4",
      "SA": "#ff8c00",
      "TAS": "#2ca02c",
      "ACT": "#d62728",
      "NT": "#9467bd",
    };

    const tooltip = d3.select("body").append("div").attr("class", "lp-tooltip").style("display", "none");

    // ---------- SUMMARY PANEL ----------
    function updateSummary(displayData, selectedJurisdiction = "All") {
      const fmt = d3.format(",");
      const totalFines = d3.sum(displayData, (d) => d.total);
      const topJurisdiction = displayData.reduce((max, d) =>
        d.total > max.total ? d : max
      );

      summaryWrap.html("");

      const wrap = summaryWrap.append("div")
        .style("display", "flex")
        .style("gap", "48px")
        .style("justify-content", "center")
        .style("padding", "8px 4px");

      // Total fines (all jurisdictions)
      const left = wrap.append("div").style("text-align", "center");
      left.append("div")
        .style("font-size", "28px")
        .style("font-weight", "800")
        .style("color", "#0f172a")
        .text(fmt(totalFines));
      left.append("div")
        .style("color", "#64748b")
        .style("font-size", "16px")
        .style("font-weight", "600")
        .text("Total fines (all jurisdictions)");

      // Selected jurisdiction
      const mid = wrap.append("div").style("text-align", "center");
      mid.append("div")
        .style("font-size", "28px")
        .style("font-weight", "800")
        .style("color", "#2563eb")
        .text(fmt(totalFines));
      mid.append("div")
        .style("color", "#64748b")
        .style("font-size", "16px")
        .style("font-weight", "600")
        .text("Selected jurisdiction");

      // Top jurisdiction
      const right = wrap.append("div").style("text-align", "center");
      right.append("div")
        .style("font-size", "28px")
        .style("font-weight", "800")
        .style("color", "#1f77b4")
        .text(fmt(topJurisdiction.total));
      right.append("div")
        .style("color", "#64748b")
        .style("font-size", "16px")
        .style("font-weight", "600")
        .text(`Top: ${topJurisdiction.jurisdiction}`);
    }

    // ---------- RENDER HORIZONTAL BARS ----------
    function drawBars(displayData, selectedJurisdiction = "All") {
      container.html("");
      const svg = container
        .append("svg")
        .attr("viewBox", `0 0 ${fullW} ${fullH}`)
        .attr("width", "100%")
        .attr("height", fullH);

      const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

      // ---------- SCALES ----------
      const x = d3.scaleLinear().range([0, W]).nice();
      const y = d3.scaleBand().range([0, H]).padding(0.15);

      x.domain([0, d3.max(displayData, (d) => d.total) || 1]).nice();
      y.domain(displayData.map((d) => d.jurisdiction));

      // ---------- AXES ----------
      const xG = g.append("g").attr("transform", `translate(0,${H})`).attr("class", "x-axis");
      const yG = g.append("g").attr("class", "y-axis");
      const grid = g.append("g").attr("class", "x-grid");

      grid.call(d3.axisBottom(x).ticks(6).tickSize(-H).tickFormat(""));
      grid.selectAll("line").attr("stroke", "#edf2f8");
      grid.selectAll("path").remove();

      xG.call(d3.axisBottom(x).ticks(6).tickFormat(d3.format(",")))
        .selectAll("text")
        .style("font-weight", "700");

      yG.call(d3.axisLeft(y))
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
        .attr("y", H + 35)
        .attr("text-anchor", "middle")
        .attr("font-weight", 700)
        .text("Fines");

      g.append("text")
        .attr("class", "axis-label y-label")
        .attr("transform", "rotate(-90)")
        .attr("x", -H / 2)
        .attr("y", -110)
        .attr("text-anchor", "middle")
        .attr("font-weight", 800)
        .attr("font-size", 15)
        .attr("fill", "#0f172a")
        .text("Jurisdictions");

      // ---------- HORIZONTAL BARS ----------
      g.selectAll(".bar")
        .data(displayData)
        .enter()
        .append("rect")
        .attr("class", "bar")
        .attr("x", 0)
        .attr("y", (d) => y(d.jurisdiction))
        .attr("width", 0)
        .attr("height", y.bandwidth())
        .attr("rx", 3)
        .attr("fill", (d) => colorMap[d.jurisdiction])
        .attr("stroke", "#fff")
        .attr("stroke-width", 1)
        .on("mousemove", (event, d) => {
          tooltip
            .style("display", "block")
            .html(
              `<strong>${d.jurisdiction}</strong><br/>Fines: ${d3.format(",")(d.total)}`
            )
            .style("left", event.pageX + 12 + "px")
            .style("top", event.pageY + 8 + "px");
        })
        .on("mouseleave", () => tooltip.style("display", "none"))
        .transition()
        .duration(700)
        .attr("width", (d) => x(d.total));

      updateSummary(displayData, selectedJurisdiction);
    }

    // Initial draw
    drawBars(data, "All");

    // ---------- LEGEND ----------
    legendWrap.html("");
    legendWrap.style("display", "flex").style("justify-content", "center").style("gap", "4px").style("flex-wrap", "wrap");
    legendWrap
      .selectAll(".lg")
      .data(data)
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

        d3.selectAll(".bar")
          .filter((bar) => bar.jurisdiction === d.jurisdiction)
          .transition()
          .style("opacity", isInactive ? 1 : 0.12);
      })
      .each(function (d) {
        d3.select(this)
          .append("div")
          .style("width", "18px")
          .style("height", "12px")
          .style("background", colorMap[d.jurisdiction])
          .style("border-radius", "3px");

        d3.select(this)
          .append("div")
          .text(d.jurisdiction)
          .style("font-size", "12px")
          .style("font-weight", "700");
      });

    // ---------- FILTER CONTROLS ----------
    controls.html("");
    controls.style("display", "flex").style("gap", "12px").style("align-items", "center").style("justify-content", "center");

    // Sort dropdown
    controls.append("label").style("font-weight", "700").text("Sort by:");

    const sortSel = controls
      .append("select")
      .attr("id", "bar2-sort")
      .style("padding", "8px")
      .style("border-radius", "6px");

    sortSel.append("option").attr("value", "descending").text("Highest to Lowest");
    sortSel.append("option").attr("value", "ascending").text("Lowest to Highest");
    sortSel.append("option").attr("value", "alphabetical").text("Alphabetical");

    sortSel.on("change", function () {
      const sortOrder = this.value;
      let sortedData = [...data];

      if (sortOrder === "ascending") {
        sortedData.sort((a, b) => a.total - b.total);
      } else if (sortOrder === "alphabetical") {
        sortedData.sort((a, b) => a.jurisdiction.localeCompare(b.jurisdiction));
      } else {
        sortedData.sort((a, b) => b.total - a.total);
      }

      const selected = d3.select("#bar2-jurisdiction").property("value");
      const filteredData = selected === "All" ? sortedData : sortedData.filter((d) => d.jurisdiction === selected);
      drawBars(filteredData, selected);
    });

    controls.append("label").style("font-weight", "700").text("Jurisdiction:");

    const jurisdictionSel = controls
      .append("select")
      .attr("id", "bar2-jurisdiction")
      .style("padding", "8px")
      .style("border-radius", "6px");

    jurisdictionSel.append("option").attr("value", "All").text("All");

    data.forEach((d) => {
      jurisdictionSel.append("option").attr("value", d.jurisdiction).text(d.jurisdiction);
    });

    jurisdictionSel.on("change", function () {
      const selected = this.value;
      const sortOrder = d3.select("#bar2-sort").property("value");
      let sortedData = [...data];

      if (sortOrder === "ascending") {
        sortedData.sort((a, b) => a.total - b.total);
      } else if (sortOrder === "alphabetical") {
        sortedData.sort((a, b) => a.jurisdiction.localeCompare(b.jurisdiction));
      } else {
        sortedData.sort((a, b) => b.total - a.total);
      }

      const filteredData = selected === "All" ? sortedData : sortedData.filter((d) => d.jurisdiction === selected);
      drawBars(filteredData, selected);
    });

    controls
      .append("button")
      .attr("class", "reset-btn")
      .text("Reset View")
      .on("click", () => {
        d3.select("#bar2-sort").property("value", "descending");
        d3.select("#bar2-jurisdiction").property("value", "All");
        drawBars(data, "All");
      });
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", run);
  else run();
})();
