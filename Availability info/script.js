// Dashboard JavaScript for Employee Availability
class AvailabilityDashboard {
    constructor() {
        this.apiBaseUrl = 'http://localhost:5000/api';
        this.employeeData = [];
        this.charts = {
            donut: null
        };
        this.init();
    }

    init() {
        this.bindEvents();
        this.updateLastSyncTime();
        console.log('📊 Dashboard initialized');
    }

    bindEvents() {
        // Main buttons
        document.getElementById('loadDataBtn').addEventListener('click', () => this.loadData());
        
        // File upload events
        document.getElementById('uploadBtn').addEventListener('click', () => this.triggerFileUpload());
        document.getElementById('fileInput').addEventListener('change', (e) => this.handleFileUpload(e));
        
        // Refresh & Retry
        document.getElementById('refreshDataBtn').addEventListener('click', () => this.refreshData());
        document.getElementById('retryBtn').addEventListener('click', () => this.loadData());
        
        // Table Toggles
        document.getElementById('toggleTableBtn').addEventListener('click', () => this.toggleTable());
        document.getElementById('toggleHighAvailabilityBtn').addEventListener('click', () => this.toggleHighAvailabilityTable());
        document.getElementById('toggleMediumAvailabilityBtn').addEventListener('click', () => this.toggleAvailabilityTable('Medium'));
        document.getElementById('toggleLowAvailabilityBtn').addEventListener('click', () => this.toggleAvailabilityTable('Low'));
        
        // Exports
        document.getElementById('exportHighAvailabilityBtn').addEventListener('click', () => this.exportHighAvailabilityData());
        document.getElementById('exportMediumAvailabilityBtn').addEventListener('click', () => this.exportAvailabilityData('Medium'));
        document.getElementById('exportLowAvailabilityBtn').addEventListener('click', () => this.exportAvailabilityData('Low'));
        document.getElementById('exportBtn').addEventListener('click', () => this.exportData());
        
        // Settings
        document.getElementById('settingsBtn').addEventListener('click', () => this.showSettings());
    }

    // NEW: Handle donut chart slice clicks
    handleDonutSliceClick(event, activeElements) {
        if (activeElements.length > 0) {
            const clickedIndex = activeElements[0].index;
            const categories = ['High', 'Medium', 'Low'];
            const clickedCategory = categories[clickedIndex];
            this.scrollToAndToggleSection(clickedCategory);
        }
    }

    // NEW: Handle legend tile clicks
    bindLegendClickEvents() {
        const legendItems = document.querySelectorAll('.legend-item');
        legendItems.forEach((item, index) => {
            item.addEventListener('click', () => {
                const categories = ['High', 'Medium', 'Low'];
                const category = categories[index];
                this.scrollToAndToggleSection(category);
            });
        });
    }

    // NEW: Scroll to section and toggle visibility
    scrollToAndToggleSection(category) {
        let containerId;
        
        switch(category) {
            case 'High':
                containerId = 'highAvailabilityContainer';
                break;
            case 'Medium':
                containerId = 'mediumAvailabilityContainer';
                break;
            case 'Low':
                containerId = 'lowAvailabilityContainer';
                break;
            default:
                return;
        }
        
        const container = document.getElementById(containerId);
        
        if (container) {
            // Scroll to the section
            container.scrollIntoView({ 
                behavior: 'smooth', 
                block: 'start' 
            });
            
            // Toggle visibility after a short delay for smooth scroll
            setTimeout(() => {
                if (category === 'High') {
                    this.toggleHighAvailabilityTable();
                } else {
                    this.toggleAvailabilityTable(category);
                }
            }, 500);
        }
    }

    triggerFileUpload() {
        document.getElementById('fileInput').click();
    }

    async handleFileUpload(event) {
        const file = event.target.files[0];
        if (!file) return;

        const allowedTypes = ['.xlsx', '.xls', '.csv'];
        const fileExtension = '.' + file.name.split('.').pop().toLowerCase();
        
        if (!allowedTypes.includes(fileExtension)) {
            this.showToast('Please select a valid Excel or CSV file (.xlsx, .xls, .csv)', 'error');
            return;
        }

        try {
            this.showLoading();
            this.hideError();
            
            const formData = new FormData();
            formData.append('file', file);
            
            const response = await fetch(`${this.apiBaseUrl}/upload-excel`, {
                method: 'POST',
                body: formData
            });
            
            const result = await response.json();
            
            if (!response.ok) {
                throw new Error(result.message || 'Failed to upload file');
            }
            
            if (result.status === 'success' && result.data && result.data.length > 0) {
                this.employeeData = result.data;
                this.hideLoading();
                this.showCharts();
                this.updateHeaderStats();
                this.renderCharts();
                this.populateAvailabilityTables();
                this.enableButtons();
                this.showToast(`File uploaded successfully! Found ${result.data.length} employees`, 'success');
                this.updateLastSyncTime();
            } else {
                throw new Error('No employee data found in uploaded file');
            }
        } catch (error) {
            console.error('Error uploading file:', error);
            this.hideLoading();
            this.showError(error.message);
            this.showToast(error.message, 'error');
        } finally {
            event.target.value = '';
        }
    }

    async loadData() {
        try {
            this.showLoading();
            this.hideError();
            
            const response = await fetch(`${this.apiBaseUrl}/availability-data`);
            const result = await response.json();
            
            if (!response.ok) {
                throw new Error(result.message || 'Failed to load data');
            }
            
            if (result.status === 'success' && result.data && result.data.length > 0) {
                this.employeeData = result.data;
                this.hideLoading();
                this.showCharts();
                this.updateHeaderStats();
                this.renderCharts();
                this.populateAvailabilityTables();
                this.enableButtons();
                this.showToast('Data loaded successfully!', 'success');
                this.updateLastSyncTime();
            } else {
                throw new Error('No employee data found');
            }
        } catch (error) {
            console.error('Error loading data:', error);
            this.hideLoading();
            this.showError(error.message);
            this.showToast(error.message, 'error');
        }
    }

    async refreshData() {
        try {
            await fetch(`${this.apiBaseUrl}/reload-data`, { method: 'POST' });
            await this.loadData();
        } catch (error) {
            console.error('Error refreshing data:', error);
            this.showToast('Failed to refresh data', 'error');
        }
    }

    showLoading() {
        document.getElementById('loadingContainer').style.display = 'block';
        document.getElementById('chartsContainer').style.display = 'none';
        document.getElementById('errorContainer').style.display = 'none';
    }

    hideLoading() {
        document.getElementById('loadingContainer').style.display = 'none';
    }

    showError(message) {
        document.getElementById('errorContainer').style.display = 'block';
        document.getElementById('errorMessage').textContent = message;
        document.getElementById('chartsContainer').style.display = 'none';
    }

    hideError() {
        document.getElementById('errorContainer').style.display = 'none';
    }

    showCharts() {
        document.getElementById('chartsContainer').style.display = 'block';
        document.getElementById('tableContainer').style.display = 'block';
        document.getElementById('highAvailabilityContainer').style.display = 'block';
        document.getElementById('mediumAvailabilityContainer').style.display = 'block';
        document.getElementById('lowAvailabilityContainer').style.display = 'block';
    }

    updateHeaderStats() {
        const stats = this.calculateStats();
        document.getElementById('totalEmployees').textContent = stats.total;
        document.getElementById('highAvailability').textContent = stats.high;
        document.getElementById('lastUpdated').textContent = new Date().toLocaleTimeString();
    }

    calculateStats() {
        const total = this.employeeData.length;
        const high = this.employeeData.filter(emp => emp.category === 'High').length;
        const medium = this.employeeData.filter(emp => emp.category === 'Medium').length;
        const low = this.employeeData.filter(emp => emp.category === 'Low').length;
        return { total, high, medium, low };
    }

    renderCharts() {
        this.renderDonutChart();
    }

    renderDonutChart() {
        const ctx = document.getElementById('donutChart').getContext('2d');
        
        if (this.charts.donut) {
            this.charts.donut.destroy();
        }

        const stats = this.calculateStats();
        const labels = ['High (71-100%)', 'Medium (51-70%)', 'Low (0-50%)'];
        const data = [stats.high, stats.medium, stats.low];
        const colors = ['#10b981', '#f59e0b', '#ef4444'];

        this.charts.donut = new Chart(ctx, {
            type: 'doughnut',
            data: {
                labels: labels,
                datasets: [{
                    data: data,
                    backgroundColor: colors,
                    borderColor: colors,
                    borderWidth: 2,
                    hoverOffset: 8
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        display: false
                    },
                    tooltip: {
                        callbacks: {
                            label: function(context) {
                                const percentage = ((context.parsed / stats.total) * 100).toFixed(1);
                                return `${context.label}: ${context.parsed} employees (${percentage}%)`;
                            }
                        },
                        backgroundColor: 'rgba(0, 0, 0, 0.8)',
                        titleColor: '#fff',
                        bodyColor: '#fff',
                        borderColor: '#fff',
                        borderWidth: 1,
                        cornerRadius: 8
                    }
                },
                animation: {
                    duration: 1000,
                    easing: 'easeOutQuart'
                },
                // NEW: Add click event handler
                onClick: (event, activeElements) => {
                    this.handleDonutSliceClick(event, activeElements);
                }
            }
        });

        this.updateChartLegend(stats);
        // NEW: Bind click events to legend items after rendering
        setTimeout(() => this.bindLegendClickEvents(), 100);
    }

    updateChartLegend(stats) {
        const legendContainer = document.getElementById('chartLegend');
        const legendData = [
            { label: 'High Availability', color: '#10b981', count: stats.high, range: '71-100%' },
            { label: 'Medium Availability', color: '#f59e0b', count: stats.medium, range: '51-70%' },
            { label: 'Low Availability', color: '#ef4444', count: stats.low, range: '0-50%' }
        ];

        legendContainer.innerHTML = legendData.map(item => {
            const percentage = ((item.count / stats.total) * 100).toFixed(1);
            return `
                <div class="legend-item" data-category="${item.label.split(' ')[0]}">
                    <div class="legend-color" style="background-color: ${item.color};"></div>
                    <div class="legend-info">
                        <div class="legend-label">${item.label}</div>
                        <div class="legend-stats">${item.count} employees (${percentage}%) • ${item.range}</div>
                    </div>
                </div>
            `;
        }).join('');
    }

    updateLastSyncTime() {
        const now = new Date();
        const timeString = now.toLocaleTimeString();
        document.getElementById('lastUpdated').textContent = timeString;
    }

    enableButtons() {
        const buttons = document.querySelectorAll('button');
        buttons.forEach(btn => btn.disabled = false);
    }

    // KEPT: All Employees table toggle functionality
    toggleTable() {
        const tableContainer = document.getElementById('tableContainer');
        const tableWrapper = tableContainer.querySelector('.table-wrapper');
        const isHidden = tableWrapper.style.display === 'none';
        tableWrapper.style.display = isHidden ? 'block' : 'none';
        
        const button = document.getElementById('toggleTableBtn');
        button.textContent = isHidden ? '🔼 Hide All Employees' : '🔽 Show All Employees';
    }

    toggleHighAvailabilityTable() {
        const container = document.getElementById('highAvailabilityContainer');
        const table = container.querySelector('.table-wrapper');
        const isHidden = table.style.display === 'none';
        table.style.display = isHidden ? 'block' : 'none';
        
        const button = document.getElementById('toggleHighAvailabilityBtn');
        button.textContent = isHidden ? '🔼 Hide High Availability' : '🔽 Show High Availability';
    }

    toggleAvailabilityTable(category) {
        const containerId = category === 'Medium' ? 'mediumAvailabilityContainer' : 'lowAvailabilityContainer';
        const buttonId = category === 'Medium' ? 'toggleMediumAvailabilityBtn' : 'toggleLowAvailabilityBtn';
        
        const container = document.getElementById(containerId);
        const table = container.querySelector('.table-wrapper');
        const isHidden = table.style.display === 'none';
        table.style.display = isHidden ? 'block' : 'none';
        
        const button = document.getElementById(buttonId);
        button.textContent = isHidden ? `🔼 Hide ${category} Availability` : `🔽 Show ${category} Availability`;
    }

    populateAvailabilityTables() {
        this.populateTable('employeeTable', this.employeeData);
        this.populateTable('highAvailabilityTable', this.employeeData.filter(emp => emp.category === 'High'));
        this.populateTable('mediumAvailabilityTable', this.employeeData.filter(emp => emp.category === 'Medium'));
        this.populateTable('lowAvailabilityTable', this.employeeData.filter(emp => emp.category === 'Low'));
    }

    populateTable(tableId, data) {
        const tbody = document.querySelector(`#${tableId} tbody`);
        if (!tbody) return;

        tbody.innerHTML = data.map((emp, index) => `
            <tr>
                <td>${index + 1}</td>
                <td>${emp.name}</td>
                <td>${emp.email || 'N/A'}</td>
                <td>${emp.availability}%</td>
                <td><span class="status-badge status-${emp.category.toLowerCase()}">${emp.category}</span></td>
            </tr>
        `).join('');
    }

    exportData() {
        this.exportToCSV(this.employeeData, 'employee_availability_data.csv');
    }

    exportHighAvailabilityData() {
        const highAvailabilityData = this.employeeData.filter(emp => emp.category === 'High');
        this.exportToCSV(highAvailabilityData, 'high_availability_employees.csv');
    }

    exportAvailabilityData(category) {
        const filteredData = this.employeeData.filter(emp => emp.category === category);
        this.exportToCSV(filteredData, `${category.toLowerCase()}_availability_employees.csv`);
    }

    exportToCSV(data, filename) {
        if (!data || data.length === 0) {
            this.showToast('No data to export', 'warning');
            return;
        }

        const headers = ['Name', 'Email', 'Availability %', 'Category'];
        const csvContent = [
            headers.join(','),
            ...data.map(emp => [
                `"${emp.name}"`,
                `"${emp.email || 'N/A'}"`,
                emp.availability,
                emp.category
            ].join(','))
        ].join('\n');

        const blob = new Blob([csvContent], { type: 'text/csv' });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        a.click();
        window.URL.revokeObjectURL(url);
        
        this.showToast(`Data exported as ${filename}`, 'success');
    }

    showToast(message, type = 'info') {
        const toastContainer = document.getElementById('toastContainer') || this.createToastContainer();
        
        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        toast.textContent = message;
        
        toastContainer.appendChild(toast);
        
        setTimeout(() => {
            toast.remove();
        }, 3000);
    }

    createToastContainer() {
        const container = document.createElement('div');
        container.id = 'toastContainer';
        container.className = 'toast-container';
        document.body.appendChild(container);
        return container;
    }

    showSettings() {
        this.showToast('Settings functionality coming soon!', 'info');
    }
}

// Initialize dashboard when DOM is loaded
document.addEventListener('DOMContentLoaded', function() {
    window.dashboard = new AvailabilityDashboard();
});
