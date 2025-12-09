// Column chart showing fines by age group with filtering
(function () {
  const run = async () => {
    if (typeof d3 === "undefined") {
      console.error("D3 missing");
      return;
    }

    const DATA_PATH = "./data/agegroup_most_finecs.csv";

    const container = d3.select("#barchart");
    const legendWrap = d3.select("#bar-legend");
    const summaryWrap = d3.select("#bar-summary");

    // ensure controls container
    let controls = d3.select("#bar-controls");
    if (controls.empty()) {
      const card = d3.select(".chart-card");
      if (!card.empty()) card.append("div").attr("id", "bar-controls").style("margin-bottom", "12px");
      controls = d3.select("#bar-controls");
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

    // Detect columns
    const cols = raw.columns.map((c) => c.trim());
    const ageGroupCol = cols[0]; // "AGE_GROUP"
    const detectionMethodCol = cols[1]; // "DETECTION_METHOD"
    const finesCol = cols[2]; // "Sum(FINES)"

    // Aggregate data by age group and detection method
    const dataByAgeAndMethod = {};
    const allMethods = new Set();
    
    raw.forEach((row) => {
      const ageGroup = row[ageGroupCol];
      const method = row[detectionMethodCol];
      const fines = +row[finesCol] || 0;

      allMethods.add(method);

      if (!dataByAgeAndMethod[ageGroup]) {
        dataByAgeAndMethod[ageGroup] = {};
      }
      if (!dataByAgeAndMethod[ageGroup][method]) {
        dataByAgeAndMethod[ageGroup][method] = 0;
      }
      dataByAgeAndMethod[ageGroup][method] += fines;
    });

    // Sorted age groups
    const ageGroupOrder = ["0-16", "17-25", "26-39", "40-64", "65 and over"];
    
    // Create function to get data for a specific detection method
    function getDataByMethod(selectedMethod) {
      return ageGroupOrder
        .filter((ageGroup) => dataByAgeAndMethod[ageGroup])
        .map((ageGroup) => ({
          ageGroup,
          total: dataByAgeAndMethod[ageGroup][selectedMethod] || 0,
        }));
    }

    // Initial data (all methods combined for age groups)
    const data = ageGroupOrder
      .filter((ageGroup) => dataByAgeAndMethod[ageGroup])
      .map((ageGroup) => ({
        ageGroup,
        total: Object.values(dataByAgeAndMethod[ageGroup]).reduce((a, b) => a + b, 0),
      }));

    // Color palette for age groups
    const colorMap = {
      "0-16": "#1f77b4",
      "17-25": "#4a90e2",
      "26-39": "#7b68ee",
      "40-64": "#ff69b4",
      "65 and over": "#ff8c00",
    };

    const tooltip = d3.select("body").append("div").attr("class", "lp-tooltip").style("display", "none");

    // ---------- SUMMARY PANEL ----------
    function updateSummary(displayData, selectedMethod = "All") {
      const fmt = d3.format(",");
      const totalFines = d3.sum(displayData, (d) => d.total);
      const topAgeGroup = displayData.reduce((max, d) =>
        d.total > max.total ? d : max
      );

      summaryWrap.html("");

      const wrap = summaryWrap.append("div")
        .style("display", "flex")
        .style("gap", "48px")
        .style("justify-content", "center")
        .style("padding", "8px 4px");

      // Total fines (all age groups)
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
        .text("Total fines (all groups)");

      // Selected method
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
        .text("Selected method");

      // Top age group
      const right = wrap.append("div").style("text-align", "center");
      right.append("div")
        .style("font-size", "28px")
        .style("font-weight", "800")
        .style("color", "#1f77b4")
        .text(fmt(topAgeGroup.total));
      right.append("div")
        .style("color", "#64748b")
        .style("font-size", "16px")
        .style("font-weight", "600")
        .text(`Top: ${topAgeGroup.ageGroup}`);
    }

    // ---------- RENDER COLUMNS ----------
    function drawStack(displayData, selectedMethod = "All") {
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

      x0.domain(displayData.map((d) => d.ageGroup));
      y.domain([0, d3.max(displayData, (d) => d.total) || 1]).nice();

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
        .text("Age Groups");

      g.append("text")
        .attr("class", "axis-label y-label")
        .attr("transform", "rotate(-90)")
        .attr("x", -H / 2)
        .attr("y", -80)
        .attr("text-anchor", "middle")
        .attr("font-weight", 800)
        .attr("font-size", 15)
        .attr("fill", "#0f172a")
        .text("Fines");

      // ---------- COLUMNS ----------
      g.selectAll(".bar")
        .data(displayData)
        .enter()
        .append("rect")
        .attr("class", "bar")
        .attr("x", (d) => x0(d.ageGroup))
        .attr("y", (d) => y(0))
        .attr("width", x0.bandwidth())
        .attr("height", 0)
        .attr("rx", 3)
        .attr("fill", (d) => colorMap[d.ageGroup])
        .attr("stroke", "#fff")
        .attr("stroke-width", 1)
        .on("mousemove", (event, d) => {
          const methodDisplay = selectedMethod === "All" ? "(All Methods)" : selectedMethod;
          tooltip
            .style("display", "block")
            .html(
              `<strong>${d.ageGroup}</strong><br/>${methodDisplay}<br/>Fines: ${d3.format(",")(d.total)}`
            )
            .style("left", event.pageX + 12 + "px")
            .style("top", event.pageY + 8 + "px");
        })
        .on("mouseleave", () => tooltip.style("display", "none"))
        .transition()
        .duration(700)
        .attr("y", (d) => y(d.total))
        .attr("height", (d) => Math.max(0, y(0) - y(d.total)));

      updateSummary(displayData, selectedMethod);
    }

    // Initial draw
    drawStack(data);

    // ---------- LEGEND ----------
    legendWrap.html("");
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
          .filter((bar) => bar.ageGroup === d.ageGroup)
          .transition()
          .style("opacity", isInactive ? 1 : 0.12);
      })
      .each(function (d) {
        d3.select(this)
          .append("div")
          .style("width", "18px")
          .style("height", "12px")
          .style("background", colorMap[d.ageGroup])
          .style("border-radius", "3px");

        d3.select(this)
          .append("div")
          .text(d.ageGroup)
          .style("font-size", "12px")
          .style("font-weight", "700");
      });

    // ---------- FILTER CONTROLS ----------
    controls.html("");
    controls.style("display", "flex").style("gap", "12px").style("align-items", "center");

    controls.append("label").style("font-weight", "700").text("Detection Method:");

    const methodSel = controls
      .append("select")
      .attr("id", "bar-method")
      .style("padding", "8px")
      .style("border-radius", "6px");

    methodSel.append("option").attr("value", "All").text("All");

    Array.from(allMethods).sort().forEach((method) => {
      methodSel.append("option").attr("value", method).text(method);
    });

    methodSel.on("change", function () {
      const selected = this.value;
      const filteredData = selected === "All" ? data : getDataByMethod(selected);
      drawStack(filteredData, selected);
    });

    controls
      .append("button")
      .attr("class", "reset-btn")
      .text("Reset View")
      .on("click", () => {
        d3.select("#bar-method").property("value", "All");
        drawStack(data, "All");
      });
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", run);
  else run();
})();
