(function() {
  // Wait for data to be loaded by script.js
  function waitForData(callback) {
    if (window.finesByJurisdiction && window.totalFinesByYear) {
      callback();
    } else {
      setTimeout(() => waitForData(callback), 100);
    }
  }

  waitForData(() => {
    initializeInteractiveFeatures();
  });

  function initializeInteractiveFeatures() {
    // Theme Controls
    const themeSelect = document.getElementById('themeSelect');
    const darkToggle = document.getElementById('darkToggle');
    const customThemeControls = document.getElementById('customThemeControls');
    
    // Custom color pickers
    const customBg = document.getElementById('customBg');
    const customAccent = document.getElementById('customAccent');
    const customMapZero = document.getElementById('customMapZero');
    const customMapMax = document.getElementById('customMapMax');

    // Theme definitions
    const themes = {
      default: {
        '--bg': '#f8f9fa',
        '--text': '#08263a',
        '--card': '#ffffff',
        '--muted': '#6c757d',
        '--map-zero': '#e0e7ff',
        '--map-max': '#08263a',
        '--accent': '#007bff'
      },
      sunset: {
        '--bg': '#fff5f5',
        '--text': '#5a1a1a',
        '--card': '#ffffff',
        '--muted': '#8b5a5a',
        '--map-zero': '#ffe4e4',
        '--map-max': '#8b0000',
        '--accent': '#ff6b6b'
      },
      forest: {
        '--bg': '#f0f7f4',
        '--text': '#1a4d2e',
        '--card': '#ffffff',
        '--muted': '#5a7d6a',
        '--map-zero': '#d4edda',
        '--map-max': '#1a5632',
        '--accent': '#28a745'
      }
    };

    // Apply theme
    function applyTheme(themeKey) {
      const root = document.documentElement;
      if (themeKey === 'custom') {
        root.style.setProperty('--bg', customBg.value);
        root.style.setProperty('--accent', customAccent.value);
        root.style.setProperty('--map-zero', customMapZero.value);
        root.style.setProperty('--map-max', customMapMax.value);
      } else if (themes[themeKey]) {
        Object.entries(themes[themeKey]).forEach(([prop, value]) => {
          root.style.setProperty(prop, value);
        });
      }
      
      // Trigger map re-render if the render function exists
      if (window.renderChoropleth) {
        window.renderChoropleth();
      }
      
      // Trigger chart re-render if it exists
      if (window.renderAdvChart) {
        window.renderAdvChart();
      }
    }

    // Theme dropdown listener
    if (themeSelect) {
      themeSelect.addEventListener('change', (e) => {
        const theme = e.target.value;
        if (theme === 'custom') {
          customThemeControls.style.display = 'block';
        } else {
          customThemeControls.style.display = 'none';
        }
        applyTheme(theme);
      });
    }

    // Dark mode toggle
    if (darkToggle) {
      darkToggle.addEventListener('change', (e) => {
        if (e.target.checked) {
          document.body.classList.add('theme-dark');
        } else {
          document.body.classList.remove('theme-dark');
        }
        // Re-render visualizations
        if (window.renderChoropleth) window.renderChoropleth();
        if (window.renderAdvChart) window.renderAdvChart();
      });
    }

    // Custom color pickers listeners
    [customBg, customAccent, customMapZero, customMapMax].forEach(input => {
      if (input) {
        input.addEventListener('change', () => {
          if (themeSelect.value === 'custom') {
            applyTheme('custom');
          }
        });
      }
    });

    // Update Key Statistics
    function updateStats(year) {
      const statsYear = document.getElementById('statsYear');
      const statsTotalFines = document.getElementById('statsTotalFines');
      const statsTopJur = document.getElementById('statsTopJur');
      const statsChange = document.getElementById('statsChange');

      if (!window.finesByJurisdiction || !window.totalFinesByYear) return;

      // Get current year data
      const currentYearData = window.finesByJurisdiction[year] || {};
      const total = Object.values(currentYearData).reduce((sum, val) => sum + val, 0);
      
      // Find top jurisdiction
      let topJur = '-';
      let maxFines = 0;
      Object.entries(currentYearData).forEach(([jur, fines]) => {
        if (fines > maxFines) {
          maxFines = fines;
          topJur = jur;
        }
      });

      // Calculate year-over-year change
      const prevYear = year - 1;
      const prevYearData = window.finesByJurisdiction[prevYear] || {};
      const prevTotal = Object.values(prevYearData).reduce((sum, val) => sum + val, 0);
      let changeText = '-';
      if (prevTotal > 0) {
        const change = ((total - prevTotal) / prevTotal * 100).toFixed(1);
        const changeSign = change > 0 ? '+' : '';
        changeText = `${changeSign}${change}%`;
        if (statsChange) {
          statsChange.style.color = change > 0 ? '#28a745' : '#dc3545';
        }
      }

      // Update UI
      if (statsYear) statsYear.textContent = year;
      if (statsTotalFines) statsTotalFines.textContent = total.toLocaleString();
      if (statsTopJur) statsTopJur.textContent = topJur === '-' ? topJur : `${topJur} (${maxFines.toLocaleString()})`;
      if (statsChange) statsChange.textContent = changeText;
    }

    // Expose updateStats globally so it can be called from other scripts
    window.updateKeyStats = updateStats;

    // Quick Year Selection Buttons
    document.querySelectorAll('.quick-year-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const year = parseInt(e.target.dataset.year);
        const yearRange = document.getElementById('yearRange');
        const yearDisplay = document.getElementById('yearDisplay');
        
        if (yearRange) yearRange.value = year;
        if (yearDisplay) yearDisplay.textContent = year;
        
        // Trigger map update
        if (window.renderChoropleth) window.renderChoropleth();
        
        // Update stats
        updateStats(year);
      });
    });

    // Listen to year range changes to update stats
    const yearRange = document.getElementById('yearRange');
    if (yearRange) {
      yearRange.addEventListener('input', (e) => {
        updateStats(parseInt(e.target.value));
      });
      // Initial stats update
      updateStats(parseInt(yearRange.value));
    }

    // Export Options
    const downloadMapBtn = document.getElementById('downloadMapBtn');
    const downloadChartBtn = document.getElementById('downloadChartBtn');
    const exportDataBtn = document.getElementById('exportDataBtn');

    // Download Map as PNG
    if (downloadMapBtn) {
      downloadMapBtn.addEventListener('click', () => {
        const mapContainer = document.getElementById('mapContainer');
        const svg = mapContainer.querySelector('svg');
        if (!svg) {
          alert('No map to download');
          return;
        }
        
        const serializer = new XMLSerializer();
        const svgString = serializer.serializeToString(svg);
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        const img = new Image();
        
        canvas.width = svg.clientWidth || 800;
        canvas.height = svg.clientHeight || 600;
        
        img.onload = () => {
          ctx.drawImage(img, 0, 0);
          canvas.toBlob((blob) => {
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `map-${yearRange.value}.png`;
            a.click();
            URL.revokeObjectURL(url);
          });
        };
        
        img.src = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svgString)));
      });
    }

    // Download Chart as PNG
    if (downloadChartBtn) {
      downloadChartBtn.addEventListener('click', () => {
        const chartContainer = document.getElementById('advLinePlot');
        const svg = chartContainer.querySelector('svg');
        if (!svg) {
          alert('No chart to download');
          return;
        }
        
        const serializer = new XMLSerializer();
        const svgString = serializer.serializeToString(svg);
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        const img = new Image();
        
        canvas.width = svg.clientWidth || 800;
        canvas.height = svg.clientHeight || 400;
        
        img.onload = () => {
          ctx.drawImage(img, 0, 0);
          canvas.toBlob((blob) => {
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = 'chart.png';
            a.click();
            URL.revokeObjectURL(url);
          });
        };
        
        img.src = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svgString)));
      });
    }

    // Export Data as CSV
    if (exportDataBtn) {
      exportDataBtn.addEventListener('click', () => {
        if (!window.finesByJurisdiction) {
          alert('No data to export');
          return;
        }
        
        let csv = 'Year,Jurisdiction,Fines\n';
        Object.entries(window.finesByJurisdiction).forEach(([year, data]) => {
          Object.entries(data).forEach(([jur, fines]) => {
            csv += `${year},${jur},${fines}\n`;
          });
        });
        
        const blob = new Blob([csv], { type: 'text/csv' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'fines-data.csv';
        a.click();
        URL.revokeObjectURL(url);
      });
    }
  }
})();
