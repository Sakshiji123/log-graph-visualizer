// AeroPlot - Log Graph Visualizer Main Logic

// Global state
let appState = {
  fileName: '',
  fileSize: 0,
  headers: [],
  rawData: [], // Array of row arrays
  parsedData: [], // Array of row objects: { Header1: val, Header2: val }
  columnTypes: {}, // Mapping: Header -> 'time' | 'value' | 'category'
  activePlots: [], // Array of: { column: '', yAxisIndex: 0, color: '' }
  annotations: [], // Array of: { seriesName: '', x: '', y: '', comment: '', dataIndex: 0 }
  chartInstance: null,
  colorPalette: [
    '#06b6d4', // Cyan
    '#ec4899', // Pink
    '#f59e0b', // Yellow
    '#10b981', // Green
    '#8b5cf6', // Purple
    '#f97316', // Orange
    '#3b82f6', // Blue
    '#e11d48'  // Rose
  ],
  currentColorIndex: 0
};

// Annotation Modal State
let activeModalAnnotation = null; // Stores annotation object if editing

document.addEventListener('DOMContentLoaded', () => {
  initDOMElements();
  initChart();
});

// Cache DOM Elements
let el = {};
function initDOMElements() {
  el.fileInput = document.getElementById('log-file-input');
  el.delimiterSelect = document.getElementById('delimiter-select');
  el.customRegexGroup = document.querySelector('.id-custom-regex');
  el.customRegexInput = document.getElementById('custom-regex-input');
  el.hasHeaderCheckbox = document.getElementById('has-header-checkbox');
  el.btnLoadSample = document.getElementById('btn-load-sample');
  
  el.xAxisSelect = document.getElementById('x-axis-select');
  el.xAxisType = document.getElementById('x-axis-type');
  el.yAxisSelect = document.getElementById('y-axis-select');
  el.yAxisIndexSelect = document.getElementById('y-axis-index');
  el.btnAddYAxis = document.getElementById('btn-add-y-axis');
  el.activePlotsList = document.getElementById('active-plots-list');
  
  el.annotationsContainer = document.getElementById('annotations-container');
  el.btnClearAnnotations = document.getElementById('btn-clear-annotations');
  
  el.labelFilename = document.getElementById('label-filename');
  el.labelFilesize = document.getElementById('label-filesize');
  el.emptyState = document.getElementById('empty-state');
  
  el.tableSearch = document.getElementById('table-search');
  el.dataTable = document.getElementById('data-table');
  
  el.annotationModal = document.getElementById('annotation-modal');
  el.annotationModalTitle = document.getElementById('annotation-modal-title');
  el.annoSeriesName = document.getElementById('annotation-series-name');
  el.annoXVal = document.getElementById('annotation-x-val');
  el.annoYVal = document.getElementById('annotation-y-val');
  el.annoCommentInput = document.getElementById('annotation-comment-input');
  el.btnDeleteAnno = document.getElementById('btn-delete-annotation');
  el.btnCancelAnno = document.getElementById('btn-cancel-modal');
  el.btnSaveAnno = document.getElementById('btn-save-annotation');
  el.btnCloseAnno = document.getElementById('btn-close-modal');

  // Bind Events
  el.fileInput.addEventListener('change', handleFileSelect);
  el.btnLoadSample.addEventListener('click', loadSampleLog);
  el.delimiterSelect.addEventListener('change', () => {
    if (el.delimiterSelect.value === 'custom') {
      el.customRegexGroup.style.display = 'flex';
    } else {
      el.customRegexGroup.style.display = 'none';
    }
    if (appState.rawData.length > 0) {
      reparseData();
    }
  });
  
  el.customRegexInput.addEventListener('input', debounce(() => {
    if (appState.rawData.length > 0) {
      reparseData();
    }
  }, 500));
  
  el.hasHeaderCheckbox.addEventListener('change', () => {
    if (appState.rawData.length > 0) {
      reparseData();
    }
  });
  
  el.xAxisSelect.addEventListener('change', () => {
    // Sync recommended scale type
    const col = el.xAxisSelect.value;
    if (col && appState.columnTypes[col]) {
      el.xAxisType.value = appState.columnTypes[col];
    }
    updateChart();
  });
  
  el.xAxisType.addEventListener('change', updateChart);
  
  el.btnAddYAxis.addEventListener('click', addYAxisPlot);
  
  el.tableSearch.addEventListener('input', handleTableSearch);
  
  // Annotation Modal Event Listeners
  el.btnCancelAnno.addEventListener('click', hideAnnotationModal);
  el.btnCloseAnno.addEventListener('click', hideAnnotationModal);
  el.btnSaveAnno.addEventListener('click', saveAnnotation);
  el.btnDeleteAnno.addEventListener('click', deleteAnnotation);
  el.btnClearAnnotations.addEventListener('click', clearAllAnnotations);

  // Resize chart with window resize
  window.addEventListener('resize', () => {
    if (appState.chartInstance) {
      appState.chartInstance.resize();
    }
  });
}

// Initialise ECharts Canvas
function initChart() {
  const chartDom = document.getElementById('chart-canvas');
  appState.chartInstance = echarts.init(chartDom, 'dark');
  
  // Bind click event to graph points
  appState.chartInstance.on('click', (params) => {
    if (params.componentType === 'series') {
      const seriesName = params.seriesName;
      const xVal = params.value[0];
      const yVal = params.value[1];
      const dataIndex = params.dataIndex;
      
      showAnnotationModal(seriesName, xVal, yVal, dataIndex);
    }
  });
}

// Format byte size
function formatBytes(bytes) {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

// File Select Handlers
function handleFileSelect(e) {
  const file = e.target.files[0];
  if (!file) return;
  
  processFile(file);
}

function processFile(file) {
  appState.fileName = file.name;
  appState.fileSize = file.size;
  
  el.labelFilename.textContent = file.name;
  el.labelFilesize.textContent = `Loading file: ${formatBytes(file.size)}...`;
  
  const reader = new FileReader();
  reader.onload = function(e) {
    const text = e.target.result;
    parseRawText(text);
  };
  reader.readAsText(file);
}

// Hardcoded demo log fallback for local file:// access to bypass browser CORS block
const DEMO_LOG_FALLBACK = `Timestamp,LogLevel,CPU_Usage_Pct,Memory_MB,Request_Latency_ms,Active_Connections,Bytes_Sent,Status_Code
2026-06-04T10:00:00Z,INFO,12.5,256,12,120,4096,200
2026-06-04T10:01:00Z,INFO,14.2,258,15,125,5120,200
2026-06-04T10:02:00Z,INFO,15.8,260,14,132,6144,200
2026-06-04T10:03:00Z,WARNING,45.2,310,85,150,12288,200
2026-06-04T10:04:00Z,INFO,18.1,280,18,141,8192,200
2026-06-04T10:05:00Z,INFO,16.5,282,15,138,7168,200
2026-06-04T10:06:00Z,INFO,17.0,285,16,145,9216,200
2026-06-04T10:07:00Z,ERROR,92.4,512,450,280,35840,500
2026-06-04T10:08:00Z,INFO,35.8,420,120,210,16384,200
2026-06-04T10:09:00Z,INFO,22.1,380,45,175,10240,200
2026-06-04T10:10:00Z,INFO,19.5,350,22,160,9216,200
2026-06-04T10:11:00Z,INFO,18.0,345,20,155,8192,200
2026-06-04T10:12:00Z,INFO,17.2,342,19,150,8192,200
2026-06-04T10:13:00Z,WARNING,65.0,410,180,240,28672,200
2026-06-04T10:14:00Z,INFO,28.4,390,55,190,14336,200
2026-06-04T10:15:00Z,INFO,21.0,375,28,172,11264,200
2026-06-04T10:16:00Z,INFO,19.2,370,25,165,10240,200
2026-06-04T10:17:00Z,INFO,18.5,368,22,160,9216,200
2026-06-04T10:18:00Z,INFO,18.0,365,21,158,9216,200
2026-06-04T10:19:00Z,ERROR,98.1,720,820,350,65536,500
2026-06-04T10:20:00Z,WARNING,55.4,510,250,290,32768,503
2026-06-04T10:21:00Z,INFO,32.1,450,95,220,18432,200
2026-06-04T10:22:00Z,INFO,24.5,410,40,185,12288,200
2026-06-04T10:23:00Z,INFO,20.2,395,25,170,10240,200
2026-06-04T10:24:00Z,INFO,19.0,390,22,164,9216,200
2026-06-04T10:25:00Z,INFO,18.2,388,20,160,9216,200
2026-06-04T10:26:00Z,INFO,17.8,385,18,155,8192,200
2026-06-04T10:27:00Z,INFO,17.5,382,18,150,8192,200
2026-06-04T10:28:00Z,INFO,17.2,380,17,148,8192,200
2026-06-04T10:29:00Z,INFO,17.0,378,16,145,8192,200
2026-06-04T10:30:00Z,INFO,16.8,375,16,142,8192,200`;

// Load prepackaged sample log
async function loadSampleLog() {
  el.labelFilename.textContent = 'sample_log.log';
  el.labelFilesize.textContent = 'Loading demo data...';
  
  try {
    // If local file context, fetch will fail due to CORS
    if (window.location.protocol === 'file:') {
      console.warn('Running in file:// context. Falling back to embedded sample data.');
      appState.fileName = 'sample_log.log (Embedded)';
      appState.fileSize = DEMO_LOG_FALLBACK.length;
      parseRawText(DEMO_LOG_FALLBACK);
      return;
    }
    
    const response = await fetch('sample_log.log');
    if (!response.ok) throw new Error('Demo file not found');
    const text = await response.text();
    appState.fileName = 'sample_log.log';
    appState.fileSize = text.length; // Approximate
    parseRawText(text);
  } catch (err) {
    console.warn('Fetch failed, falling back to embedded sample data.', err);
    appState.fileName = 'sample_log.log (Embedded)';
    appState.fileSize = DEMO_LOG_FALLBACK.length;
    parseRawText(DEMO_LOG_FALLBACK);
  }
}

// Parse Raw Text content
let fullTextCache = '';
function parseRawText(text) {
  fullTextCache = text;
  reparseData();
}

function reparseData() {
  if (!fullTextCache) return;
  
  // Split into lines
  const lines = fullTextCache.split(/\r?\n/).filter(line => line.trim().length > 0);
  if (lines.length === 0) {
    alert('Empty log file loaded');
    return;
  }
  
  // Autodetect delimiter if needed
  let delimiter = el.delimiterSelect.value;
  if (delimiter === 'auto') {
    delimiter = detectDelimiter(lines.slice(0, 10));
  }
  
  let headers = [];
  let rows = [];
  
  if (delimiter === 'custom') {
    const regexStr = el.customRegexInput.value;
    if (!regexStr) {
      el.labelFilesize.textContent = 'Waiting for regex pattern...';
      return;
    }
    
    try {
      const regex = new RegExp(regexStr);
      // Parse with Regex
      let matchCount = 0;
      lines.forEach((line, idx) => {
        const matches = line.match(regex);
        if (matches) {
          matchCount++;
          // Skip first element of match (the entire string)
          const fields = matches.slice(1);
          if (idx === 0) {
            // Generate dummy headers or match variables if it's the first match
            headers = fields.map((_, i) => `Group_${i + 1}`);
          }
          rows.push(fields);
        }
      });
      
      if (matchCount === 0) {
        el.labelFilesize.textContent = 'No lines matched the custom regex pattern.';
        return;
      }
    } catch (e) {
      el.labelFilesize.textContent = `Regex Error: ${e.message}`;
      return;
    }
  } else {
    // Delimited Parsing
    lines.forEach((line) => {
      // Basic delimited split
      let fields = [];
      if (delimiter === ' ') {
        // Handle consecutive spaces as single delimiter
        fields = line.split(/\s+/).filter(f => f.length > 0);
      } else {
        fields = line.split(delimiter);
      }
      rows.push(fields);
    });
  }
  
  // Handle Headers
  const hasHeader = el.hasHeaderCheckbox.checked;
  if (hasHeader && rows.length > 0) {
    headers = rows[0].map(h => h.trim().replace(/^["']|["']$/g, '')); // Strip quotes
    rows = rows.slice(1); // Exclude header line
  } else if (rows.length > 0) {
    headers = rows[0].map((_, idx) => `Column_${idx + 1}`);
  }
  
  // Clear empty final rows
  rows = rows.filter(r => r.length > 0);
  
  // Build structured objects
  const parsedData = rows.map((row) => {
    let obj = {};
    headers.forEach((header, colIdx) => {
      // Default to empty if missing
      const val = row[colIdx] !== undefined ? row[colIdx].trim().replace(/^["']|["']$/g, '') : '';
      obj[header] = val;
    });
    return obj;
  });
  
  appState.headers = headers;
  appState.rawData = rows;
  appState.parsedData = parsedData;
  
  // Detect column data types
  inferColumnTypes();
  
  // Update control state
  populateSelectors();
  
  // Clear state for active series and annotations for a new file load
  if (appState.fileName !== localStorage.getItem('last_loaded_file')) {
    appState.activePlots = [];
    appState.annotations = [];
    appState.currentColorIndex = 0;
    localStorage.setItem('last_loaded_file', appState.fileName);
  } else {
    // Reload local storage annotations if file is the same
    loadAnnotationsFromStorage();
  }
  
  // Reset table search
  el.tableSearch.value = '';
  
  // Render updates
  updatePlotsUI();
  updateAnnotationsUI();
  renderDataTable(parsedData);
  
  // Update headers info
  el.labelFilesize.textContent = `${formatBytes(appState.fileSize)} | ${parsedData.length} records parsed successfully`;
  
  // Auto plot first columns for X and Y to help the user get started
  autoPlotDefaultColumns();
}

// Guess Delimiter
function detectDelimiter(sampleLines) {
  const delimiters = [',', '\t', ';', '|', ' '];
  let bestDelim = ',';
  let maxFields = 0;
  
  delimiters.forEach(delim => {
    let consistent = true;
    let prevCount = -1;
    let totalCount = 0;
    
    sampleLines.forEach((line) => {
      let count = 0;
      if (delim === ' ') {
        count = line.split(/\s+/).filter(f => f.length > 0).length;
      } else {
        count = line.split(delim).length;
      }
      
      totalCount += count;
      if (prevCount !== -1 && count !== prevCount) {
        consistent = false;
      }
      prevCount = count;
    });
    
    if (consistent && totalCount > sampleLines.length && prevCount > maxFields) {
      maxFields = prevCount;
      bestDelim = delim;
    }
  });
  
  return bestDelim;
}

// Deduce Data Type for Columns
function inferColumnTypes() {
  appState.columnTypes = {};
  
  appState.headers.forEach((header) => {
    let numericCount = 0;
    let timeCount = 0;
    let filledCount = 0;
    
    // Sample up to 50 rows
    const sampleSize = Math.min(appState.parsedData.length, 50);
    for (let i = 0; i < sampleSize; i++) {
      const val = appState.parsedData[i][header];
      if (val !== undefined && val !== '') {
        filledCount++;
        // Check if numeric
        if (!isNaN(Number(val))) {
          numericCount++;
        }
        // Check if Date (contains separator like - or : and parses)
        if (val.includes('-') || val.includes(':') || val.includes('/')) {
          const t = Date.parse(val);
          if (!isNaN(t)) {
            timeCount++;
          }
        }
      }
    }
    
    if (filledCount === 0) {
      appState.columnTypes[header] = 'category';
    } else if (timeCount / filledCount > 0.7) {
      appState.columnTypes[header] = 'time';
    } else if (numericCount / filledCount > 0.7) {
      appState.columnTypes[header] = 'value';
    } else {
      appState.columnTypes[header] = 'category';
    }
  });
}

// Populate UI dropdown options
function populateSelectors() {
  // Clear
  el.xAxisSelect.innerHTML = '';
  el.yAxisSelect.innerHTML = '';
  
  if (appState.headers.length === 0) {
    el.xAxisSelect.disabled = true;
    el.yAxisSelect.disabled = true;
    el.btnAddYAxis.disabled = true;
    el.tableSearch.disabled = true;
    return;
  }
  
  appState.headers.forEach((header) => {
    const optX = document.createElement('option');
    optX.value = header;
    optX.textContent = `${header} (${appState.columnTypes[header]})`;
    el.xAxisSelect.appendChild(optX);
    
    // Y-Axis mapping options (exclude non-numeric columns generally, but allow them just in case)
    const optY = document.createElement('option');
    optY.value = header;
    const isNum = appState.columnTypes[header] === 'value';
    optY.textContent = `${header} ${isNum ? '(numeric)' : `(${appState.columnTypes[header]})`}`;
    el.yAxisSelect.appendChild(optY);
  });
  
  el.xAxisSelect.disabled = false;
  el.yAxisSelect.disabled = false;
  el.btnAddYAxis.disabled = false;
  el.tableSearch.disabled = false;
  
  // Set X-axis to first time/date column if found, else first column
  const timeCol = appState.headers.find(h => appState.columnTypes[h] === 'time');
  if (timeCol) {
    el.xAxisSelect.value = timeCol;
    el.xAxisType.value = 'time';
  } else {
    el.xAxisSelect.selectedIndex = 0;
    el.xAxisType.value = appState.columnTypes[appState.headers[0]] || 'category';
  }
}

// Automatically plot initial series to get started
function autoPlotDefaultColumns() {
  const xCol = el.xAxisSelect.value;
  // Find first numeric columns different from X column
  const numericCols = appState.headers.filter(h => h !== xCol && appState.columnTypes[h] === 'value');
  
  if (numericCols.length > 0) {
    // Plot first numeric column on Y1
    addPlot(numericCols[0], 0);
    
    // If another exists, plot on Y2
    if (numericCols.length > 1) {
      addPlot(numericCols[1], 1);
    }
  } else {
    // Fallback: plot second column of whatever type
    const altCols = appState.headers.filter(h => h !== xCol);
    if (altCols.length > 0) {
      addPlot(altCols[0], 0);
    }
  }
  
  updatePlotsUI();
  updateChart();
}

// Add a column plot definition
function addPlot(columnName, yAxisIdx) {
  // Prevent duplicate plots of the same column
  if (appState.activePlots.some(p => p.column === columnName)) return;
  
  const color = appState.colorPalette[appState.currentColorIndex % appState.colorPalette.length];
  appState.currentColorIndex++;
  
  appState.activePlots.push({
    column: columnName,
    yAxisIndex: yAxisIdx,
    color: color
  });
}

function addYAxisPlot() {
  const col = el.yAxisSelect.value;
  const idx = parseInt(el.yAxisIndexSelect.value);
  
  if (!col) return;
  
  addPlot(col, idx);
  updatePlotsUI();
  updateChart();
}

function removePlot(columnName) {
  appState.activePlots = appState.activePlots.filter(p => p.column !== columnName);
  
  // Also filter out any annotations for this specific plotted series
  appState.annotations = appState.annotations.filter(a => a.seriesName !== columnName);
  saveAnnotationsToStorage();
  
  updatePlotsUI();
  updateAnnotationsUI();
  updateChart();
}

// Update Active Plots sidebar interface
function updatePlotsUI() {
  el.activePlotsList.innerHTML = '';
  
  if (appState.activePlots.length === 0) {
    el.activePlotsList.innerHTML = `<div style="font-size:0.8rem; color:var(--text-muted); text-align:center; padding: 0.5rem 0;">No active plots configured</div>`;
    return;
  }
  
  appState.activePlots.forEach((plot) => {
    const item = document.createElement('div');
    item.className = 'axis-mapping-item';
    
    const badgeClass = `badge-y${plot.yAxisIndex + 1}`;
    const badgeLabel = `Y-Axis ${plot.yAxisIndex + 1}`;
    
    item.innerHTML = `
      <div class="axis-mapping-header">
        <span class="axis-mapping-title" title="${plot.column}" style="border-left: 3px solid ${plot.color}; padding-left: 5px;">
          ${plot.column}
        </span>
        <button class="btn-icon-delete" data-col="${plot.column}" title="Remove plot">
          <svg width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
        </button>
      </div>
      <div class="axis-mapping-row">
        <span class="axis-mapping-badge ${badgeClass}">${badgeLabel}</span>
        <select class="form-select axis-select-sm" data-col="${plot.column}">
          <option value="0" ${plot.yAxisIndex === 0 ? 'selected' : ''}>Y1 (Left)</option>
          <option value="1" ${plot.yAxisIndex === 1 ? 'selected' : ''}>Y2 (Right)</option>
          <option value="2" ${plot.yAxisIndex === 2 ? 'selected' : ''}>Y3 (Right Off)</option>
          <option value="3" ${plot.yAxisIndex === 3 ? 'selected' : ''}>Y4 (Left Off)</option>
        </select>
      </div>
    `;
    
    // Bind change listener to small dropdown
    const select = item.querySelector('select');
    select.addEventListener('change', (e) => {
      plot.yAxisIndex = parseInt(e.target.value);
      updatePlotsUI();
      updateChart();
    });
    
    // Bind remove button click
    const btnDel = item.querySelector('.btn-icon-delete');
    btnDel.addEventListener('click', () => {
      removePlot(plot.column);
    });
    
    el.activePlotsList.appendChild(item);
  });
}

// Dynamic ECharts option constructor
function updateChart() {
  const xCol = el.xAxisSelect.value;
  if (!xCol || appState.activePlots.length === 0) {
    el.emptyState.classList.remove('hidden');
    appState.chartInstance.clear();
    return;
  }
  
  el.emptyState.classList.add('hidden');
  
  const xType = el.xAxisType.value;
  
  // Extract unique indices used
  const usedYIndices = [...new Set(appState.activePlots.map(p => p.yAxisIndex))];
  
  // Define full static list of Y-Axes, display depending on usage
  const yAxisConfigs = [
    {
      type: 'value',
      name: 'Y1',
      position: 'left',
      show: usedYIndices.includes(0),
      axisLine: { show: true, lineStyle: { color: '#ffffff' } },
      splitLine: { show: true, lineStyle: { color: 'rgba(255, 255, 255, 0.05)' } }
    },
    {
      type: 'value',
      name: 'Y2',
      position: 'right',
      show: usedYIndices.includes(1),
      axisLine: { show: true, lineStyle: { color: '#ffffff' } },
      splitLine: { show: false }
    },
    {
      type: 'value',
      name: 'Y3',
      position: 'right',
      offset: 65,
      show: usedYIndices.includes(2),
      axisLine: { show: true, lineStyle: { color: '#ffffff' } },
      splitLine: { show: false }
    },
    {
      type: 'value',
      name: 'Y4',
      position: 'left',
      offset: 65,
      show: usedYIndices.includes(3),
      axisLine: { show: true, lineStyle: { color: '#ffffff' } },
      splitLine: { show: false }
    }
  ];
  
  // Prepare series data arrays
  const series = appState.activePlots.map((plot) => {
    // Generate coordinate pairs [X_val, Y_val]
    const data = appState.parsedData.map((row) => {
      let xRaw = row[xCol];
      let yRaw = parseFloat(row[plot.column]);
      
      // If it's time, verify parsing
      if (xType === 'time') {
        const timeParsed = Date.parse(xRaw);
        if (!isNaN(timeParsed)) {
          xRaw = timeParsed; // Use numeric timestamp for time coordinate
        }
      } else if (xType === 'value') {
        xRaw = parseFloat(xRaw);
      }
      return [xRaw, isNaN(yRaw) ? null : yRaw];
    });
    
    // Filter out annotations belonging to this series
    const seriesAnnos = appState.annotations.filter(a => a.seriesName === plot.column);
    const markPointData = seriesAnnos.map((anno) => {
      let xVal = anno.x;
      if (xType === 'time') {
        const parsed = Date.parse(xVal);
        if (!isNaN(parsed)) xVal = parsed;
      } else if (xType === 'value') {
        xVal = parseFloat(xVal);
      }
      
      return {
        name: anno.comment,
        coord: [xVal, anno.y],
        value: anno.comment.substring(0, 15) + (anno.comment.length > 15 ? '...' : ''),
        label: {
          show: true,
          position: 'top',
          color: '#ffffff',
          backgroundColor: 'rgba(15, 17, 33, 0.85)',
          borderColor: plot.color,
          borderWidth: 1,
          borderRadius: 4,
          padding: [4, 8],
          formatter: '{b}'
        },
        symbol: 'pin',
        symbolSize: 22,
        itemStyle: {
          color: plot.color
        }
      };
    });
    
    return {
      name: plot.column,
      type: 'line',
      yAxisIndex: plot.yAxisIndex,
      data: data,
      showSymbol: false,
      smooth: true,
      lineStyle: {
        width: 2.5,
        color: plot.color
      },
      itemStyle: {
        color: plot.color
      },
      markPoint: {
        data: markPointData
      }
    };
  });
  
  // Base chart configuration options
  const option = {
    backgroundColor: 'transparent',
    grid: {
      left: usedYIndices.includes(3) ? '12%' : '6%',
      right: usedYIndices.includes(2) ? '12%' : '6%',
      top: '15%',
      bottom: '15%',
      containLabel: true
    },
    tooltip: {
      trigger: 'axis',
      className: 'echarts-tooltip-dark',
      borderWidth: 0,
      backgroundColor: 'transparent',
      shadowColor: 'transparent',
      axisPointer: {
        type: 'cross',
        label: {
          backgroundColor: '#1b1e36'
        }
      }
    },
    legend: {
      data: appState.activePlots.map(p => p.column),
      textStyle: { color: '#9ca3af', fontFamily: 'Plus Jakarta Sans' },
      top: '2%'
    },
    // Visual data zoom controls (Zoom & Pan)
    dataZoom: [
      {
        type: 'inside', // Enables mouse scroll wheel / trackpad zoom & pan
        xAxisIndex: [0]
      },
      {
        type: 'slider', // Visual zoom slider at bottom of graph
        show: true,
        xAxisIndex: [0],
        bottom: '2%',
        height: 20,
        borderColor: 'rgba(255,255,255,0.05)',
        textStyle: { color: '#9ca3af' },
        handleStyle: { color: '#06b6d4' }
      }
    ],
    // Toolbox features
    toolbox: {
      feature: {
        dataZoom: {
          yAxisIndex: 'none',
          title: {
            zoom: 'Area Zoom',
            back: 'Zoom Reset'
          }
        },
        restore: { title: 'Reset View' },
        saveAsImage: { title: 'Export Chart' }
      },
      iconStyle: {
        borderColor: '#9ca3af'
      },
      emphasis: {
        iconStyle: {
          borderColor: '#06b6d4'
        }
      },
      right: '6%'
    },
    xAxis: {
      type: xType,
      name: xCol,
      nameLocation: 'middle',
      nameGap: 30,
      nameTextStyle: { color: '#9ca3af', fontWeight: 600 },
      axisLine: { lineStyle: { color: '#374151' } },
      axisLabel: {
        color: '#9ca3af',
        formatter: xType === 'time' ? null : undefined // ECharts auto-formats times nicely
      },
      splitLine: { show: false }
    },
    yAxis: yAxisConfigs,
    series: series
  };
  
  appState.chartInstance.setOption(option, true);
}

// Rendering Data Table in scroll zone
function renderDataTable(data) {
  const thead = el.dataTable.querySelector('thead');
  const tbody = el.dataTable.querySelector('tbody');
  
  thead.innerHTML = '';
  tbody.innerHTML = '';
  
  if (data.length === 0) {
    thead.innerHTML = '<tr><th style="color:var(--text-muted); text-align:center; padding: 2rem;">No matching data</th></tr>';
    return;
  }
  
  // Table headers
  const trHead = document.createElement('tr');
  appState.headers.forEach((header) => {
    const th = document.createElement('th');
    th.textContent = header;
    trHead.appendChild(th);
  });
  thead.appendChild(trHead);
  
  // Load first 100 rows to prevent rendering lockups on large logs
  const displayLimit = Math.min(data.length, 100);
  for (let i = 0; i < displayLimit; i++) {
    const tr = document.createElement('tr');
    appState.headers.forEach((header) => {
      const td = document.createElement('td');
      td.textContent = data[i][header];
      tr.appendChild(td);
    });
    tbody.appendChild(tr);
  }
}

// Data search handler
function handleTableSearch(e) {
  const query = e.target.value.toLowerCase().trim();
  
  if (!query) {
    renderDataTable(appState.parsedData);
    return;
  }
  
  // Filter entire dataset
  const filtered = appState.parsedData.filter((row) => {
    return appState.headers.some((header) => {
      const val = row[header];
      return val && val.toLowerCase().includes(query);
    });
  });
  
  renderDataTable(filtered);
}

// Annotation Modal Handlers
function showAnnotationModal(seriesName, xVal, yVal, dataIndex) {
  // Format datetime if time axis
  let xDisplay = xVal;
  if (el.xAxisType.value === 'time') {
    xDisplay = new Date(xVal).toISOString();
  }
  
  // Check if an annotation already exists at this point
  const existingAnno = appState.annotations.find(
    a => a.seriesName === seriesName && String(a.x) === String(xDisplay)
  );
  
  activeModalAnnotation = {
    seriesName: seriesName,
    x: xDisplay,
    y: parseFloat(yVal),
    dataIndex: dataIndex
  };
  
  el.annoSeriesName.value = seriesName;
  el.annoXVal.value = xDisplay;
  el.annoYVal.value = yVal;
  
  if (existingAnno) {
    el.annotationModalTitle.textContent = 'Edit Annotation Flag';
    el.annoCommentInput.value = existingAnno.comment;
    el.btnDeleteAnno.style.display = 'block';
  } else {
    el.annotationModalTitle.textContent = 'Create Annotation Flag';
    el.annoCommentInput.value = '';
    el.btnDeleteAnno.style.display = 'none';
  }
  
  el.annotationModal.classList.add('active');
  setTimeout(() => el.annoCommentInput.focus(), 150);
}

function hideAnnotationModal() {
  el.annotationModal.classList.remove('active');
  activeModalAnnotation = null;
}

function saveAnnotation() {
  if (!activeModalAnnotation) return;
  
  const comment = el.annoCommentInput.value.trim();
  if (!comment) {
    alert('Please enter a description for the annotation.');
    return;
  }
  
  // Look if there's an existing one to update
  const existingIdx = appState.annotations.findIndex(
    a => a.seriesName === activeModalAnnotation.seriesName && String(a.x) === String(activeModalAnnotation.x)
  );
  
  if (existingIdx !== -1) {
    appState.annotations[existingIdx].comment = comment;
  } else {
    appState.annotations.push({
      seriesName: activeModalAnnotation.seriesName,
      x: activeModalAnnotation.x,
      y: activeModalAnnotation.y,
      comment: comment,
      dataIndex: activeModalAnnotation.dataIndex
    });
  }
  
  saveAnnotationsToStorage();
  updateAnnotationsUI();
  updateChart();
  hideAnnotationModal();
}

function deleteAnnotation() {
  if (!activeModalAnnotation) return;
  
  appState.annotations = appState.annotations.filter(
    a => !(a.seriesName === activeModalAnnotation.seriesName && String(a.x) === String(activeModalAnnotation.x))
  );
  
  saveAnnotationsToStorage();
  updateAnnotationsUI();
  updateChart();
  hideAnnotationModal();
}

function clearAllAnnotations() {
  if (confirm('Are you sure you want to delete all annotation flags on the current graph?')) {
    appState.annotations = [];
    saveAnnotationsToStorage();
    updateAnnotationsUI();
    updateChart();
  }
}

// Render active annotations sidebar items
function updateAnnotationsUI() {
  el.annotationsContainer.innerHTML = '';
  
  if (appState.annotations.length === 0) {
    el.annotationsContainer.innerHTML = `<div style="font-size:0.8rem; color:var(--text-muted); text-align:center; padding: 0.5rem 0;">No annotations added yet</div>`;
    el.btnClearAnnotations.style.display = 'none';
    return;
  }
  
  el.btnClearAnnotations.style.display = 'block';
  
  appState.annotations.forEach((anno) => {
    // Lookup color of series for indicator line
    const plot = appState.activePlots.find(p => p.column === anno.seriesName);
    const color = plot ? plot.color : 'var(--accent-cyan)';
    
    const item = document.createElement('div');
    item.className = 'annotation-item';
    item.innerHTML = `
      <div class="annotation-details">
        <span class="annotation-label" style="color: ${color};" title="${anno.seriesName}">
          ${anno.seriesName}
        </span>
        <span class="annotation-comment" title="${anno.comment}">"${anno.comment}"</span>
        <span class="annotation-coords">X: ${anno.x} | Y: ${anno.y}</span>
      </div>
      <button class="btn-icon-delete" title="Delete Flag">
        <svg width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
      </button>
    `;
    
    // Clicking the text details pans/focuses the chart to that point
    item.querySelector('.annotation-details').addEventListener('click', () => {
      focusChartOnPoint(anno);
    });
    
    // Delete click
    item.querySelector('.btn-icon-delete').addEventListener('click', (e) => {
      e.stopPropagation();
      appState.annotations = appState.annotations.filter(a => a !== anno);
      saveAnnotationsToStorage();
      updateAnnotationsUI();
      updateChart();
    });
    
    el.annotationsContainer.appendChild(item);
  });
}

// Center/focus chart on a specific annotation point
function focusChartOnPoint(anno) {
  const xType = el.xAxisType.value;
  let xVal = anno.x;
  
  if (xType === 'time') {
    xVal = Date.parse(anno.x);
  } else if (xType === 'value') {
    xVal = parseFloat(anno.x);
  }
  
  if (isNaN(xVal)) return;
  
  // Find index of xVal in series data
  // Zoom in to a window around the coordinate (e.g. 5 indices left and right)
  const xCol = el.xAxisSelect.value;
  const matchIdx = appState.parsedData.findIndex((row) => {
    let rowVal = row[xCol];
    if (xType === 'time') {
      return Date.parse(rowVal) === xVal;
    } else if (xType === 'value') {
      return parseFloat(rowVal) === xVal;
    }
    return String(rowVal) === String(xVal);
  });
  
  if (matchIdx === -1) return;
  
  const total = appState.parsedData.length;
  // Express zoom in percentage values
  const paddingPercent = 10; // Zoom to 10% of window width
  const centerPercent = (matchIdx / total) * 100;
  
  const start = Math.max(0, centerPercent - paddingPercent);
  const end = Math.min(100, centerPercent + paddingPercent);
  
  appState.chartInstance.dispatchAction({
    type: 'dataZoom',
    start: start,
    end: end
  });
  
  // Highlight the data point
  appState.chartInstance.dispatchAction({
    type: 'showTip',
    seriesIndex: 0,
    dataIndex: matchIdx
  });
}

// Local Storage helpers
function saveAnnotationsToStorage() {
  if (!appState.fileName) return;
  const key = `annotations_${appState.fileName}`;
  localStorage.setItem(key, JSON.stringify(appState.annotations));
}

function loadAnnotationsFromStorage() {
  if (!appState.fileName) return;
  const key = `annotations_${appState.fileName}`;
  const stored = localStorage.getItem(key);
  if (stored) {
    try {
      appState.annotations = JSON.parse(stored);
    } catch (e) {
      appState.annotations = [];
    }
  } else {
    appState.annotations = [];
  }
}

// General Utilities
function debounce(func, wait) {
  let timeout;
  return function executedFunction(...args) {
    const later = () => {
      clearTimeout(timeout);
      func(...args);
    };
    clearTimeout(timeout);
    timeout = setTimeout(later, wait);
  };
}
