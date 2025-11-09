/**
 * Canvas Manager
 * Handles all canvas drawing operations, rendering, and optimization
 */

class CanvasManager {
    constructor(canvasElement) {
        this.canvas = canvasElement;
        this.ctx = canvasElement.getContext('2d', { willReadFrequently: false });
        
        // Drawing state
        this.isDrawing = false;
        this.currentTool = 'brush';
        this.currentColor = '#000000';
        this.brushSize = 3;
        
        // Path tracking for smooth drawing
        this.currentPath = [];
        this.lastPoint = null;
        
        // Performance optimization - drawing buffer
        this.drawingBuffer = [];
        this.bufferTimeout = null;
        this.BUFFER_INTERVAL = 16; // 60 FPS
        this.BUFFER_SIZE = 10; // Send after 10 points
        
        // FPS tracking
        this.lastFrameTime = Date.now();
        this.frameCount = 0;
        this.fps = 60;
        
        this.initialize();
    }

    initialize() {
        this.resizeCanvas();
        window.addEventListener('resize', () => this.resizeCanvas());
        
        // Set canvas properties for smooth rendering
        this.ctx.lineCap = 'round';
        this.ctx.lineJoin = 'round';
        this.ctx.imageSmoothingEnabled = true;
        
        this.setupEventListeners();
        this.startFPSCounter();
    }

    resizeCanvas() {
        const container = this.canvas.parentElement;
        const rect = container.getBoundingClientRect();
        
        // Store current canvas content
        const imageData = this.ctx.getImageData(0, 0, this.canvas.width, this.canvas.height);
        
        // Resize
        this.canvas.width = rect.width;
        this.canvas.height = rect.height;
        
        // Restore content
        this.ctx.putImageData(imageData, 0, 0);
        
        // Reapply context settings
        this.ctx.lineCap = 'round';
        this.ctx.lineJoin = 'round';
    }

    setupEventListeners() {
        // Mouse events
        this.canvas.addEventListener('mousedown', (e) => this.handleDrawStart(e));
        this.canvas.addEventListener('mousemove', (e) => this.handleDrawMove(e));
        this.canvas.addEventListener('mouseup', () => this.handleDrawEnd());
        this.canvas.addEventListener('mouseleave', () => this.handleDrawEnd());
        
        // Touch events for mobile
        this.canvas.addEventListener('touchstart', (e) => {
            e.preventDefault();
            const touch = e.touches[0];
            const mouseEvent = new MouseEvent('mousedown', {
                clientX: touch.clientX,
                clientY: touch.clientY
            });
            this.canvas.dispatchEvent(mouseEvent);
        }, { passive: false });
        
        this.canvas.addEventListener('touchmove', (e) => {
            e.preventDefault();
            const touch = e.touches[0];
            const mouseEvent = new MouseEvent('mousemove', {
                clientX: touch.clientX,
                clientY: touch.clientY
            });
            this.canvas.dispatchEvent(mouseEvent);
        }, { passive: false });
        
        this.canvas.addEventListener('touchend', (e) => {
            e.preventDefault();
            this.canvas.dispatchEvent(new MouseEvent('mouseup', {}));
        });
    }

    getCoordinates(event) {
        const rect = this.canvas.getBoundingClientRect();
        const scaleX = this.canvas.width / rect.width;
        const scaleY = this.canvas.height / rect.height;
        
        return {
            x: (event.clientX - rect.left) * scaleX,
            y: (event.clientY - rect.top) * scaleY
        };
    }

    handleDrawStart(event) {
        this.isDrawing = true;
        const point = this.getCoordinates(event);
        this.lastPoint = point;
        this.currentPath = [point];
        
        // Notify WebSocket
        if (window.wsManager) {
            window.wsManager.emitDrawStart({
                tool: this.currentTool,
                color: this.currentColor,
                size: this.brushSize,
                point: point
            });
        }
    }

    handleDrawMove(event) {
        const point = this.getCoordinates(event);
        
        // Always send cursor position
        if (window.wsManager) {
            window.wsManager.emitCursorMove(point);
        }

        if (!this.isDrawing) return;
        
        // Draw locally immediately for responsiveness
        this.drawLine(this.lastPoint, point, this.currentColor, this.brushSize, this.currentTool);
        
        // Add to path
        this.currentPath.push(point);
        
        // Buffer for network transmission
        this.bufferPoint(point);
        
        this.lastPoint = point;
        this.frameCount++;
    }

    handleDrawEnd() {
        if (!this.isDrawing) return;
        
        this.isDrawing = false;
        
        // Flush any remaining buffered points
        if (this.bufferTimeout) {
            clearTimeout(this.bufferTimeout);
            this.flushBuffer();
        }
        
        // Send complete path to server
        if (window.wsManager) {
            window.wsManager.emitDrawEnd({
                tool: this.currentTool,
                color: this.currentColor,
                size: this.brushSize,
                path: this.currentPath
            });
        }
        
        this.currentPath = [];
        this.lastPoint = null;
    }

    bufferPoint(point) {
        this.drawingBuffer.push(point);
        
        // Clear existing timeout
        if (this.bufferTimeout) {
            clearTimeout(this.bufferTimeout);
        }
        
        // Send if buffer is full or after interval
        if (this.drawingBuffer.length >= this.BUFFER_SIZE) {
            this.flushBuffer();
        } else {
            this.bufferTimeout = setTimeout(() => {
                this.flushBuffer();
            }, this.BUFFER_INTERVAL);
        }
    }

    flushBuffer() {
        if (this.drawingBuffer.length === 0) return;
        
        if (window.wsManager) {
            window.wsManager.emitDrawing({
                tool: this.currentTool,
                color: this.currentColor,
                size: this.brushSize,
                points: [...this.drawingBuffer]
            });
        }
        
        this.drawingBuffer = [];
    }

    drawLine(from, to, color, size, tool) {
        this.ctx.save();
        
        if (tool === 'eraser') {
            this.ctx.globalCompositeOperation = 'destination-out';
            this.ctx.strokeStyle = 'rgba(0,0,0,1)';
        } else {
            this.ctx.globalCompositeOperation = 'source-over';
            this.ctx.strokeStyle = color;
        }
        
        this.ctx.lineWidth = size;
        this.ctx.beginPath();
        this.ctx.moveTo(from.x, from.y);
        this.ctx.lineTo(to.x, to.y);
        this.ctx.stroke();
        
        this.ctx.restore();
    }

    drawPath(points, color, size, tool) {
        if (!points || points.length === 0) return;
        
        if (points.length === 1) {
            // Single point - draw a dot
            this.ctx.save();
            if (tool === 'eraser') {
                this.ctx.globalCompositeOperation = 'destination-out';
                this.ctx.fillStyle = 'rgba(0,0,0,1)';
            } else {
                this.ctx.globalCompositeOperation = 'source-over';
                this.ctx.fillStyle = color;
            }
            this.ctx.beginPath();
            this.ctx.arc(points[0].x, points[0].y, size / 2, 0, Math.PI * 2);
            this.ctx.fill();
            this.ctx.restore();
            return;
        }
        
        // Draw smooth path with quadratic curves
        this.ctx.save();
        
        if (tool === 'eraser') {
            this.ctx.globalCompositeOperation = 'destination-out';
            this.ctx.strokeStyle = 'rgba(0,0,0,1)';
        } else {
            this.ctx.globalCompositeOperation = 'source-over';
            this.ctx.strokeStyle = color;
        }
        
        this.ctx.lineWidth = size;
        this.ctx.beginPath();
        this.ctx.moveTo(points[0].x, points[0].y);
        
        // Use quadratic curves for smooth lines
        for (let i = 1; i < points.length - 1; i++) {
            const xc = (points[i].x + points[i + 1].x) / 2;
            const yc = (points[i].y + points[i + 1].y) / 2;
            this.ctx.quadraticCurveTo(points[i].x, points[i].y, xc, yc);
        }
        
        // Draw last segment
        if (points.length > 1) {
            this.ctx.lineTo(points[points.length - 1].x, points[points.length - 1].y);
        }
        
        this.ctx.stroke();
        this.ctx.restore();
    }

    drawRemoteStroke(data) {
        const { points, color, size, tool } = data;
        
        if (points.length < 2) {
            // Draw single point
            if (points.length === 1) {
                this.ctx.save();
                if (tool === 'eraser') {
                    this.ctx.globalCompositeOperation = 'destination-out';
                    this.ctx.fillStyle = 'rgba(0,0,0,1)';
                } else {
                    this.ctx.fillStyle = color;
                }
                this.ctx.beginPath();
                this.ctx.arc(points[0].x, points[0].y, size / 2, 0, Math.PI * 2);
                this.ctx.fill();
                this.ctx.restore();
            }
        } else {
            // Draw lines between points
            for (let i = 0; i < points.length - 1; i++) {
                this.drawLine(points[i], points[i + 1], color, size, tool);
            }
        }
    }

    clearCanvas() {
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    }

    getCanvasState() {
        return this.canvas.toDataURL();
    }

    loadCanvasState(dataURL) {
        if (!dataURL) {
            this.clearCanvas();
            return;
        }
        
        const img = new Image();
        img.onload = () => {
            this.clearCanvas();
            this.ctx.drawImage(img, 0, 0);
        };
        img.onerror = () => {
            console.error('Failed to load canvas state');
        };
        img.src = dataURL;
    }

    setTool(tool) {
        this.currentTool = tool;
        this.canvas.style.cursor = tool === 'eraser' ? 'grab' : 'crosshair';
    }

    setColor(color) {
        this.currentColor = color;
        // Switch to brush if using eraser
        if (this.currentTool === 'eraser') {
            this.setTool('brush');
            // Update UI
            document.querySelectorAll('.tool-btn').forEach(btn => {
                btn.classList.toggle('active', btn.dataset.tool === 'brush');
            });
        }
    }

    setBrushSize(size) {
        this.brushSize = Math.max(1, Math.min(50, size));
        // Update size indicator
        const indicator = document.getElementById('sizeIndicator');
        if (indicator) {
            indicator.style.width = `${this.brushSize}px`;
            indicator.style.height = `${this.brushSize}px`;
        }
    }

    startFPSCounter() {
        setInterval(() => {
            const now = Date.now();
            const delta = now - this.lastFrameTime;
            this.fps = Math.round((this.frameCount * 1000) / delta);
            this.frameCount = 0;
            this.lastFrameTime = now;
            
            const fpsElement = document.getElementById('fpsCounter');
            if (fpsElement) {
                fpsElement.textContent = this.fps;
            }
        }, 1000);
    }
}

// Export for global access
window.CanvasManager = CanvasManager;