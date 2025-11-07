// line.js

// Wait until the page fully loads
document.addEventListener("DOMContentLoaded", function () {
  // Get the canvas element
  const ctx = document.getElementById("lineChart").getContext("2d");

  // Example dataset (you can replace with your real data)
  const years = [2008, 2010, 2012, 2014, 2016, 2018, 2020, 2022, 2024];
  const fines = [5000, 8000, 12000, 15000, 18000, 22000, 25000, 27000, 30000];

  // Create the chart
  new Chart(ctx, {
    type: "line",
    data: {
      labels: years,
      datasets: [
        {
          label: "Mobile Phone Use Fines",
          data: fines,
          borderColor: "blue",
          backgroundColor: "rgba(0, 123, 255, 0.2)",
          fill: true,
          tension: 0.3, // smooth curve
          pointRadius: 5,
          pointBackgroundColor: "navy",
        },
      ],
    },
    options: {
      responsive: true,
      plugins: {
        title: {
          display: true,
          text: "Number of Mobile Phone Use Fines Over Time",
          font: { size: 18 },
        },
        legend: {
          position: "top",
        },
      },
      scales: {
        x: {
          title: { display: true, text: "Year" },
        },
        y: {
          title: { display: true, text: "Number of Fines" },
          beginAtZero: true,
        },
      },
    },
  });
});
