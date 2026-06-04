# AeroPlot — Interactive Log Graph Visualizer

AeroPlot is a premium, pure-frontend single-page web application designed to parse log files or CSVs and visualize coordinates/values on a high-performance interactive charting canvas.

👉 **[Live Demo URL](https://yourusername.github.io/log-graph-visualizer/)** *(Replace with your GitHub username once deployed)*

## Features

1. **Multi-Axis Interactive Graphing**: Map different columns to up to 4 independent Y-Axes (Left, Right, Left Offset, Right Offset) to visualize differing metric scales together.
2. **Smooth Zoom & Pan**: Pinch-to-zoom, scroll wheel scaling, area selection, and timeline sliders to navigate through thousands of log lines effortlessly.
3. **Sticky Point Annotations**: Click any coordinate directly on a curve to attach sticky neon marker flags containing comments/descriptions. Hover or click markers to focus.
4. **Flexible Log Parsing**: Auto-detects delimiters (comma, tab, space, semicolon, pipe) or parses using custom regular expression groups.
5. **Data Stream Preview**: Filter, search, and sort rows inside an integrated table view.

## Technology Stack

* **Core Structure**: HTML5 Semantic Markup
* **Styling**: Modern CSS3 (Glassmorphism, CSS Variables, dark-theme variables, responsive flexbox layout)
* **Visualization Engine**: [Apache ECharts](https://echarts.apache.org/en/index.html)

## Getting Started Locally

Simply clone the repository and double-click `index.html` to run:

```bash
git clone https://github.com/yourusername/log-graph-visualizer.git
cd log-graph-visualizer
# Open index.html in a web browser
```

## Deployment (GitHub Pages)

This project has no backend server or compilation steps, making it perfect for free, zero-config hosting on **GitHub Pages**:

1. Push this folder to a public repository on GitHub.
2. Go to **Settings** > **Pages** in your GitHub repository.
3. Under **Build and deployment**, select **Deploy from a branch**.
4. Choose the `main` branch and click **Save**.
5. Your app will go live at `https://<yourusername>.github.io/log-graph-visualizer/` in a few minutes!
