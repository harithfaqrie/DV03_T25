/* =========================================================================
   BAR CHART JS — MERGED (AGE GROUP + JURISDICTION)
   Fully Responsive Version — Option B + Align Summary + Animated Numbers
   ========================================================================= */

(function () {
    const run = async () => {
        if (typeof d3 === "undefined") {
            console.error("D3 missing");
            return;
        }

        /* ================================================================
           COMMON SETTINGS
        ================================================================= */

        const fullW = 1200;
        const fullH = 600;
        const margin = { top: 40, right: 40, bottom: 80, left: 120 };
        const W = fullW - margin.left - margin.right;
        const H = fullH - margin.top - margin.bottom;

        const tooltip = d3.select("body")
            .append("div")
            .attr("class", "lp-tooltip")
            .style("display", "none");

        /* Animated number function */
        function animateNumber(el, start, end, duration = 700) {
            const diff = end - start;
            const startTime = performance.now();

            function frame(now) {
                const progress = Math.min((now - startTime) / duration, 1);
                const value = Math.floor(start + diff * progress);
                el.textContent = d3.format(",")(value);
                if (progress < 1) requestAnimationFrame(frame);
            }
            requestAnimationFrame(frame);
        }

        /* ================================================================
           CHART 1 — AGE GROUP FINES
        ================================================================= */

        const AGE_DATA_PATH = "./data/agegroup_most_fines.csv";

        const ageContainer = d3.select("#barchart");
        const ageLegendWrap = d3.select("#bar-legend");
        const ageSummary = d3.select("#bar-summary");
        let ageControls = d3.select("#bar-controls");

        ageContainer.html("Loading chart…");

        let ageRaw = [];
        try {
            ageRaw = d3.csvParse(await (await fetch(AGE_DATA_PATH)).text());
        } catch {
            ageContainer.html("Dataset not found.");
            return;
        }

        const AGE_COL = ageRaw.columns[0];
        const METHOD_COL = ageRaw.columns[1];
        const FINE_COL = ageRaw.columns[2];

        const ageGroups = ["0-16", "17-25", "26-39", "40-64", "65 and over"];
        const allMethods = [...new Set(ageRaw.map(d => d[METHOD_COL]))];

        const finesByGroup = {};
        ageRaw.forEach((r) => {
            const g = r[AGE_COL], m = r[METHOD_COL], v = +r[FINE_COL] || 0;
            if (!finesByGroup[g]) finesByGroup[g] = {};
            if (!finesByGroup[g][m]) finesByGroup[g][m] = 0;
            finesByGroup[g][m] += v;
        });

        const colorAge = {
            "0-16": "#1f77b4",
            "17-25": "#4a90e2",
            "26-39": "#7b68ee",
            "40-64": "#ff69b4",
            "65 and over": "#ff8c00",
        };

        function getAgeData(method) {
            return ageGroups.map(g => ({
                ageGroup: g,
                total: method === "All"
                    ? Object.values(finesByGroup[g] || {}).reduce((a, b) => a + b, 0)
                    : (finesByGroup[g]?.[method] || 0)
            }));
        }

        function updateAgeSummary(data) {
            const fmt = d3.format(",");
            const total = d3.sum(data, d => d.total);
            const top = data.reduce((best, d) => d.total > best.total ? d : best, { total: 0 });

            ageSummary.html(`
                <div class="summary-flex">
                    <div class="lp-total">
                        <div class="lp-total-number" id="age-total">0</div>
                        <div class="lp-total-label">Total fines</div>
                    </div>

                    <div class="lp-stat-card">
                        <div class="lp-stat-num" id="age-top" style="color:#1f77b4">0</div>
                        <div class="lp-stat-label">Highest: ${top.ageGroup}</div>
                    </div>
                </div>
            `);

            animateNumber(document.getElementById("age-total"), 0, total);
            animateNumber(document.getElementById("age-top"), 0, top.total);
        }

        function drawAgeChart(data, method = "All") {
            ageContainer.html("");

            const wrap = ageContainer.append("div")
                .style("width", "100%")
                .style("max-width", "1300px")
                .style("margin", "auto");

            const svg = wrap.append("svg")
                .attr("width", "100%")
                .attr("viewBox", `0 0 ${fullW} ${fullH}`);

            const g = svg.append("g")
                .attr("transform", `translate(${margin.left},${margin.top})`);

            const x = d3.scaleBand().domain(data.map(d => d.ageGroup)).range([0, W]).padding(0.25);
            const y = d3.scaleLinear().domain([0, d3.max(data, d => d.total)]).range([H, 0]).nice();

            /* Axes */
            g.append("g")
                .attr("transform", `translate(0,${H})`)
                .call(d3.axisBottom(x));

            g.append("g").call(d3.axisLeft(y).ticks(6).tickFormat(d3.format(",")));

            /* Labels */
            g.append("text")
                .attr("x", W / 2)
                .attr("y", H + 55)
                .style("font-weight", "700")
                .style("font-size", "16px")
                .attr("text-anchor", "middle")
                .text("Age Groups");

            g.append("text")
                .attr("transform", "rotate(-90)")
                .attr("x", -H / 2)
                .attr("y", -80)
                .style("font-weight", "700")
                .style("font-size", "16px")
                .attr("text-anchor", "middle")
                .text("Fines");

            /* Bars */
            g.selectAll(".bar")
                .data(data)
                .enter()
                .append("rect")
                .attr("x", d => x(d.ageGroup))
                .attr("y", d => y(d.total))
                .attr("width", x.bandwidth())
                .attr("height", d => H - y(d.total))
                .attr("fill", d => colorAge[d.ageGroup])
                .on("mousemove", (event, d) => {
                    tooltip.style("display", "block")
                        .html(`<strong>${d.ageGroup}</strong><br>${method}<br>Fines: ${d3.format(",")(d.total)}`)
                        .style("left", event.pageX + 10 + "px")
                        .style("top", event.pageY + 10 + "px");
                })
                .on("mouseleave", () => tooltip.style("display", "none"));

            updateAgeSummary(data);
        }

        /* Controls */
        ageControls.html(`
            <div class="summary-controls-row">
                <label>Detection Method:</label>
                <select id="age-method"></select>
                <button class="reset-btn" id="age-reset">Reset View</button>
            </div>
        `);

        const methodSel = d3.select("#age-method");
        methodSel.append("option").attr("value", "All").text("All");
        allMethods.forEach(m => methodSel.append("option").attr("value", m).text(m));

        methodSel.on("change", function () {
            drawAgeChart(getAgeData(this.value), this.value);
        });

        d3.select("#age-reset").on("click", () => {
            methodSel.property("value", "All");
            drawAgeChart(getAgeData("All"), "All");
        });

        drawAgeChart(getAgeData("All"), "All");

        /* Legend */
        ageLegendWrap.html("");
        ageLegendWrap.selectAll(".lg")
            .data(ageGroups)
            .enter()
            .append("div")
            .attr("class", "lg")
            .style("display", "inline-flex")
            .style("gap", "8px")
            .each(function (g) {
                d3.select(this).append("div")
                    .style("width", "18px")
                    .style("height", "12px")
                    .style("background", colorAge[g]);
                d3.select(this).append("span").text(g).style("font-weight", "700");
            });

        /* ================================================================
           CHART 2 — JURISDICTION FINES (HORIZONTAL)
        ================================================================= */

        const JUR_PATH = "./data/jurisdiction_highest_fines.csv";

        const jurContainer = d3.select("#barchart2");
        const jurLegendWrap = d3.select("#bar2-legend");
        const jurSummary = d3.select("#bar2-summary");
        let jurControls = d3.select("#bar2-controls");

        jurContainer.html("Loading…");

        let jurRaw = [];
        try {
            jurRaw = d3.csvParse(await (await fetch(JUR_PATH)).text());
        } catch {
            jurContainer.html("Dataset not found.");
            return;
        }

        const JUR_COL = jurRaw.columns[0];
        const TOTAL_COL = jurRaw.columns[1];

        let jurData = jurRaw.map(d => ({
            jurisdiction: d[JUR_COL],
            total: +d[TOTAL_COL]
        }));

        const colorJur = {
            "NSW": "#1f77b4",
            "QLD": "#7b68ee",
            "VIC": "#4a90e2",
            "ACT": "#d62728",
            "SA": "#ff8c00",
            "WA": "#ff69b4",
            "TAS": "#2ca02c",
            "NT": "#9467bd"
        };

        function updateJurSummary(data) {
            const total = d3.sum(data, d => d.total);
            const top = data.reduce((best, d) => d.total > best.total ? d : best, { total: 0 });

            jurSummary.html(`
                <div class="summary-flex">
                    <div class="lp-total">
                        <div class="lp-total-number" id="jur-total">0</div>
                        <div class="lp-total-label">Total fines</div>
                    </div>

                    <div class="lp-stat-card">
                        <div class="lp-stat-num" id="jur-top" style="color:#1f77b4">0</div>
                        <div class="lp-stat-label">Highest: ${top.jurisdiction}</div>
                    </div>
                </div>
            `);

            animateNumber(document.getElementById("jur-total"), 0, total);
            animateNumber(document.getElementById("jur-top"), 0, top.total);
        }

        function drawJurChart(data) {
            jurContainer.html("");

            const wrap = jurContainer.append("div")
                .style("width", "100%")
                .style("max-width", "1300px")
                .style("margin", "auto");

            const svg = wrap.append("svg")
                .attr("width", "100%")
                .attr("viewBox", `0 0 ${fullW} ${fullH}`);

            const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

            const x = d3.scaleLinear().domain([0, d3.max(data, d => d.total)]).range([0, W]).nice();
            const y = d3.scaleBand().domain(data.map(d => d.jurisdiction)).range([0, H]).padding(0.2);

            g.append("g").call(d3.axisLeft(y));
            g.append("g").attr("transform", `translate(0,${H})`)
                .call(d3.axisBottom(x).ticks(6).tickFormat(d3.format(",")));

            g.append("text")
                .attr("transform", "rotate(-90)")
                .attr("x", -H / 2)
                .attr("y", -80)
                .attr("text-anchor", "middle")
                .style("font-weight", "700")
                .style("font-size", "16px")
                .text("Jurisdictions");

            g.append("text")
                .attr("x", W / 2)
                .attr("y", H + 55)
                .attr("text-anchor", "middle")
                .style("font-weight", "700")
                .style("font-size", "16px")
                .text("Fines");

            g.selectAll(".bar")
                .data(data)
                .enter()
                .append("rect")
                .attr("y", d => y(d.jurisdiction))
                .attr("height", y.bandwidth())
                .attr("width", d => x(d.total))
                .attr("fill", d => colorJur[d.jurisdiction])
                .on("mousemove", (event, d) => {
                    tooltip.style("display", "block")
                        .html(`<strong>${d.jurisdiction}</strong><br>Fines: ${d3.format(",")(d.total)}`)
                        .style("left", event.pageX + 10 + "px")
                        .style("top", event.pageY + 10 + "px");
                })
                .on("mouseleave", () => tooltip.style("display", "none"));

            updateJurSummary(data);
        }

        /* Controls */
        jurControls.html(`
            <div class="summary-controls-row">
                <label>Sort by:</label>
                <select id="jur-sort"></select>
                <button class="reset-btn" id="jur-reset">Reset View</button>
            </div>
        `);

        const sortSel = d3.select("#jur-sort");
        sortSel.append("option").attr("value", "desc").text("Highest → Lowest");
        sortSel.append("option").attr("value", "asc").text("Lowest → Highest");
        sortSel.append("option").attr("value", "alpha").text("Alphabetical");

        sortSel.on("change", function () {
            let sorted = [...jurData];
            if (this.value === "asc") sorted.sort((a, b) => a.total - b.total);
            else if (this.value === "alpha") sorted.sort((a, b) => a.jurisdiction.localeCompare(b.jurisdiction));
            else sorted.sort((a, b) => b.total - a.total);

            drawJurChart(sorted);
        });

        d3.select("#jur-reset").on("click", () => {
            sortSel.property("value", "desc");
            drawJurChart(jurData);
        });

        drawJurChart(jurData);

        /* Legend */
        jurLegendWrap.html("");
        jurLegendWrap.selectAll(".lg")
            .data(jurData)
            .enter()
            .append("div")
            .attr("class", "lg")
            .style("display", "inline-flex")
            .style("gap", "8px")
            .each(function (d) {
                d3.select(this).append("div")
                    .style("width", "18px")
                    .style("height", "12px")
                    .style("background", colorJur[d.jurisdiction]);
                d3.select(this).append("span").text(d.jurisdiction).style("font-weight", "700");
            });

    };

    if (document.readyState === "loading")
        document.addEventListener("DOMContentLoaded", run);
    else run();
})();
