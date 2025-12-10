// lineplot.js - Line plot showing total fines by detection method over years
(function () {
  document.addEventListener("DOMContentLoaded", async () => {
    if (typeof d3 === "undefined") {
      console.error("D3 missing");
      return;
    }

    const DATA_PATHS = [
      "./data/total_fines_2008-2024.csv"
    ];

    const container = d3.select("#lineplot");
    const panel = d3.select("#lp-panel");
    const controlsWrap = d3.select("#lp-controls");

    const fullW = 1200, fullH = 520;
    const margin = { top: 30, right: 90, bottom: 70, left: 120 };
    const W = fullW - margin.left - margin.right;
    const H = fullH - margin.top - margin.bottom;

    const palette =
      (d3.schemeTableau10 || [])
        .concat(d3.schemeCategory10 || [])
        .concat(d3.schemePaired || []);

    const settings = {
      strokeWidth: 2.6,
      showLabels: true
    };

    // SVG Setup
    container.html("");
    const svg = container.append("svg")
      .attr("viewBox", `0 0 ${fullW} ${fullH}`)
      .attr("width", "100%");

    const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);
    const xG = g.append("g").attr("transform", `translate(0,${H})`);
    const yG = g.append("g");

    const tooltip = d3.select("body")
      .append("div")
      .attr("class", "lp-tooltip")
      .style("display", "none");

    let xScale = d3.scalePoint().range([0, W]).padding(0.5);
    let yScale = d3.scaleLinear().range([H, 0]);

    const lineGen = d3.line()
      .x(d => xScale(String(d.year)))
      .y(d => yScale(d.value))
      .curve(d3.curveMonotoneX);

    // Load dataset
    let raw = null;
    for (const p of DATA_PATHS) {
      try {
        const res = await fetch(p);
        if (!res.ok) continue;
        raw = d3.csvParse(await res.text());
        break;
      } catch {}
    }
    if (!raw) return;

    // Column mappings
    const cols = raw.columns.map(c => c.trim());
    const low = cols.map(c => c.toLowerCase());
    const colGuess = r => low.findIndex(c => r.test(c));

    const yearCol = cols[colGuess(/^year/)] || cols[0];
    const detectCol = cols[colGuess(/detection|method/)] || cols[1];
    const sumCol = cols[colGuess(/fine|sum/)] || cols[2];

    raw.forEach(r => {
      r[yearCol] = String(r[yearCol]).trim();
      r[detectCol] = String(r[detectCol]).trim();
      r._value = +String(r[sumCol]).replace(/[^0-9.\-]/g, "") || 0;
    });

    const years = [...new Set(raw.map(r => r[yearCol]))].sort((a, b) => +a - +b);

    // Group dataset
    const grouped = d3.rollups(
      raw,
      rows => d3.sum(rows, r => r._value),
      r => r[detectCol],
      r => r[yearCol]
    );

    let origPlotData = grouped.map((d, i) => {
      const mapYears = new Map(d[1]);
      return {
        key: d[0],
        color: palette[i % palette.length],
        values: years.map(y => ({
          year: y,
          value: mapYears.get(y) || 0
        }))
      };
    });

    // Add TOTAL Series
    const totalsByYear = years.map(y => ({
      year: y,
      value: d3.sum(origPlotData, s => s.values.find(v => v.year == y).value)
    }));

    origPlotData.unshift({
      key: "All",
      color: "#0d47a1",
      values: totalsByYear
    });

    // Filter state
    let active = new Set(["All"]);

    // Controls (RESET + DROPDOWN)
    controlsWrap.html("")
      .style("padding", "12px")
      .style("background", "#fff")
      .style("border-radius", "10px")
      .style("border", "1px solid rgba(2,6,23,0.03)");

    const row = controlsWrap.append("div")
      .style("display", "flex")
      .style("gap", "16px")
      .style("align-items", "center")
      .style("justify-content", "center");

    row.append("button")
      .text("Reset View")
      .attr("class", "reset-btn")
      .on("click", () => {
        active = new Set(["All"]);
        sel.property("value", "All");
        render();
      });

    row.append("label")
      .text("Detection method:")
      .style("font-weight", "700");

    const sel = row.append("select")
      .attr("id", "method-select");

    sel.append("option").attr("value", "All").text("All");

    origPlotData
      .filter(s => s.key !== "All")
      .forEach(s => sel.append("option").attr("value", s.key).text(s.key));

    sel.on("change", function () {
      active = new Set([this.value]);
      render();
    });

    // Overlay for hover
    const overlay = g.append("rect")
      .attr("width", W)
      .attr("height", H)
      .style("fill", "transparent")
      .style("pointer-events", "all");

    // ------------------------------
    // TOOLTIP 
    // ------------------------------
    overlay.on("mousemove", (event) => {
      const [mx] = d3.pointer(event);
      const domain = xScale.domain();
      if (!domain) return;

      // Find nearest year
      let closest = domain[0], minDist = Infinity;
      domain.forEach(y => {
        const dist = Math.abs(xScale(y) - mx);
        if (dist < minDist) {
          minDist = dist;
          closest = y;
        }
      });

      const selected = [...active][0];

      // CASE 1: ALL — show full table popup
      if (selected === "All") {
        let html = `<div style="font-weight:700;font-size:16px;margin-bottom:4px">${closest}</div>`;

        origPlotData.forEach(s => {
          const rec = s.values.find(v => v.year === closest);
          const val = rec ? rec.value : 0;

          html += `
            <div style="margin:2px 0;color:${s.color};font-weight:600">
              ${s.key} : ${d3.format(",")(val)}
            </div>`;
        });

        tooltip
          .style("display", "block")
          .html(html)
          .style("left", event.pageX + 15 + "px")
          .style("top", event.pageY + 15 + "px");

        return;
      }

      // CASE 2: Single method only
      let html = `<div style="font-weight:700;font-size:16px;margin-bottom:4px">${closest}</div>`;

      const activeSeries = origPlotData.find(s => s.key === selected);
      if (activeSeries) {
        const rec = activeSeries.values.find(v => v.year === closest);
        const val = rec ? rec.value : 0;

        html += `
          <div style="margin:2px 0;color:${activeSeries.color};font-weight:700;">
            ${selected} : ${d3.format(",")(val)}
          </div>`;
      }

      tooltip
        .style("display", "block")
        .html(html)
        .style("left", event.pageX + 15 + "px")
        .style("top", event.pageY + 15 + "px");
    })
    .on("mouseleave", () => tooltip.style("display", "none"));

    render();
    renderSummary();

    // ---------------------- RENDER FUNCTION ----------------------
    function render() {
      g.selectAll(".lp-series").remove();
      svg.selectAll(".lp-endlabel").remove();
      svg.selectAll(".axis-label").remove();

      const plotData = origPlotData.filter(d => active.has(d.key));

      xScale.domain(years);
      const yMax = d3.max(plotData.flatMap(s => s.values.map(v => v.value)));
      yScale.domain([0, yMax]).nice();

      // Grid
      const gridColor = "#edf2f8";
      const yGrid = g.selectAll(".y-grid").data([null]);
      yGrid.enter().append("g").attr("class", "y-grid")
        .merge(yGrid)
        .call(d3.axisLeft(yScale).ticks(6).tickSize(-W).tickFormat(""));
      g.select(".y-grid").selectAll("line").attr("stroke", gridColor);

      // Axes
      xG.call(d3.axisBottom(xScale))
        .selectAll("text")
        .attr("transform", "rotate(-20)")
        .style("text-anchor", "end");

      yG.call(d3.axisLeft(yScale).ticks(6).tickFormat(d3.format(",")));

      // Axis labels
      svg.append("text")
        .attr("class", "axis-label")
        .attr("x", margin.left + W / 2)
        .attr("y", margin.top + H + 55)
        .attr("text-anchor", "middle")
        .style("font-weight", "700")
        .text("Year");

      svg.append("text")
        .attr("class", "axis-label")
        .attr("transform", "rotate(-90)")
        .attr("x", -(margin.top + H / 2))
        .attr("y", margin.left - 90)
        .attr("text-anchor", "middle")
        .style("font-weight", "700")
        .text("Fines");

      // Lines
      const series = g.selectAll(".lp-series")
        .data(plotData)
        .enter()
        .append("g")
        .attr("class", "lp-series");

      series.append("path")
        .attr("fill", "none")
        .attr("stroke", d => d.color)
        .attr("stroke-width", settings.strokeWidth)
        .attr("d", d => lineGen(d.values));

      // Dots
      series.selectAll("circle")
        .data(d => d.values.map(v => ({ ...v, series: d.key, color: d.color })))
        .enter()
        .append("circle")
        .attr("r", 4)
        .attr("fill", d => d.color)
        .attr("stroke", "#fff")
        .attr("stroke-width", 0.7)
        .attr("cx", d => xScale(String(d.year)))
        .attr("cy", d => yScale(d.value));

      // END LABELS
      plotData.forEach(s => {
        const last = s.values[s.values.length - 1];
        svg.append("text")
          .attr("class", "lp-endlabel")
          .attr("x", margin.left + xScale(last.year) + 10)
          .attr("y", margin.top + yScale(last.value))
          .attr("fill", s.color)
          .style("font-size", "12px")
          .style("font-weight", "700")
          .text(s.key);
      });

      renderSummary();
    }

   // ---------------------- SUMMARY PANEL ----------------------
function renderSummary() {
  const fmt = d3.format(",");

  const totalAll = d3.sum(raw, d => d._value);
  const selectedMethod = [...active][0];

  const selectedTotal =
    selectedMethod === "All"
      ? d3.sum(origPlotData[0].values, v => v.value)
      : d3.sum(raw, d => d[detectCol] === selectedMethod ? d._value : 0);

  const totals = origPlotData
    .filter(s => s.key !== "All")
    .map(s => ({
      key: s.key,
      total: d3.sum(s.values, v => v.value),
      color: s.color
    }))
    .sort((a, b) => b.total - a.total);

  const top = totals[0];

  panel.html("");

  const wrap = panel.append("div")
    .style("display", "flex")
    .style("gap", "48px")
    .style("justify-content", "center")
    .style("padding", "8px 4px");

  // Total (All Groups)
  const left = wrap.append("div").style("text-align", "center");
  left.append("div")
    .style("font-size", "28px")
    .style("font-weight", "800")
    .style("color", "#0f172a")
    .text(fmt(totalAll));
  left.append("div")
    .style("color", "#64748b")
    .style("font-size", "16px")
    .style("font-weight", "600")
    .text("Total fines (all groups)");

  // Selected
  const mid = wrap.append("div").style("text-align", "center");
  mid.append("div")
    .style("font-size", "28px")
    .style("font-weight", "800")
    .style("color", "#2563eb")
    .text(fmt(selectedTotal));
  mid.append("div")
    .style("color", "#64748b")
    .text("Selected method");

  // Top method
  const right = wrap.append("div").style("text-align", "center");
  right.append("div")
    .style("font-size", "28px")
    .style("font-weight", "800")
    .style("color", top.color)
    .text(fmt(top.total));
  right.append("div")
    .style("color", "#64748b")
    .text(`Top: ${top.key}`);

  // Dark theme toggle
  const darkToggle = document.getElementById("lp-dark-toggle");
  if (darkToggle) {
    darkToggle.addEventListener("change", () => {
      document.body.classList.toggle("dark-theme", darkToggle.checked);
      render();
    });
  }
}  

/* ------------------ LEGEND (OUTSIDE summary function) ------------------ */
function renderLegend() {
  const legend = d3.select("#lp-legend");
  legend.html("");

  legend
    .style("display", "flex")
    .style("justify-content", "center")
    .style("gap", "20px")
    .style("margin-top", "15px")
    .style("margin-bottom", "10px");

  const items = legend.selectAll(".lp-leg-item")
    .data(origPlotData)
    .enter()
    .append("div")
    .attr("class", "lp-leg-item")
    .style("display", "flex")
    .style("align-items", "center")
    .style("gap", "6px");

  items.append("div")
    .style("width", "14px")
    .style("height", "14px")
    .style("background", d => d.color)
    .style("border-radius", "3px");

  items.append("span")
    .style("font-size", "14px")
    .style("font-weight", "600")
    .text(d => d.key);
}

// Call legend AFTER rendering
renderLegend();
  });
} )();