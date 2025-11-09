/**
 * Main Application Entry Point
 * Initializes all components and coordinates the application
 */

(function() {
    'use strict';
    
    let canvasManager;
    let wsManager;

    // Wait for DOM to be ready
    document.addEventListener('DOMContentLoaded', initializeApp);

    function initializeApp() {
        console.log('%c🎨 Collaborative Canvas', 'font-size: 24px; font-weight: bold; color: #6366f1;');
        console.log('%cInitializing application...', 'color: #64748b;');

        try {
            // Initialize Canvas Manager
            const canvas = document.getElementById('drawingCanvas');
            if (!canvas) {
                throw new Error('Canvas element not found');
            }
            
            canvasManager = new CanvasManager(canvas);
            window.canvasManager = canvasManager;
            console.log('✅ Canvas Manager initialized');

            // Initialize WebSocket Manager
            wsManager = new WebSocketManager(canvasManager);
            window.wsManager = wsManager;
            console.log('✅ WebSocket Manager initialized');

            // Setup UI event listeners
            setupToolbar();
            setupKeyboardShortcuts();

            console.log('✅ Application initialized successfully');
            showWelcomeMessage();

        } catch (error) {
            console.error('❌ Failed to initialize application:', error);
            alert('Failed to initialize application. Please refresh the page.');
        }
    }

    function setupToolbar() {
        // Tool selection
        document.querySelectorAll('.tool-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const tool = btn.dataset.tool;
                canvasManager.setTool(tool);
                
                // Update UI
                document.querySelectorAll('.tool-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
            });
        });

        // Color picker
        const colorPicker = document.getElementById('colorPicker');
        colorPicker.addEventListener('input', (e) => {
            canvasManager.setColor(e.target.value);
            updateActiveColorButton(e.target.value);
        });

        // Preset colors
        document.querySelectorAll('.color-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const color = btn.dataset.color;
                canvasManager.setColor(color);
                colorPicker.value = color;
                
                // Update UI
                document.querySelectorAll('.color-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
            });
        });

        // Brush size
        const brushSize = document.getElementById('brushSize');
        const brushSizeDisplay = document.getElementById('brushSizeDisplay');
        
        brushSize.addEventListener('input', (e) => {
            const size = parseInt(e.target.value);
            canvasManager.setBrushSize(size);
            brushSizeDisplay.textContent = size;
        });

        // Action buttons
        document.getElementById('undoBtn').addEventListener('click', () => {
            if (wsManager && wsManager.isConnected) {
                wsManager.requestUndo();
            }
        });

        document.getElementById('redoBtn').addEventListener('click', () => {
            if (wsManager && wsManager.isConnected) {
                wsManager.requestRedo();
            }
        });

        document.getElementById('clearBtn').addEventListener('click', () => {
            if (confirm('Clear the entire canvas for all users? This cannot be undone.')) {
                if (wsManager && wsManager.isConnected) {
                    wsManager.clearCanvas();
                }
            }
        });
    }

    function setupKeyboardShortcuts() {
        document.addEventListener('keydown', (e) => {
            // Ignore if typing in input
            if (e.target.tagName === 'INPUT') return;

            // Tool shortcuts
            if (e.key === 'b' || e.key === 'B') {
                document.querySelector('[data-tool="brush"]').click();
            } else if (e.key === 'e' || e.key === 'E') {
                document.querySelector('[data-tool="eraser"]').click();
            }
            
            // Size shortcuts
            else if (e.key === '[') {
                e.preventDefault();
                const slider = document.getElementById('brushSize');
                slider.value = Math.max(1, parseInt(slider.value) - 1);
                slider.dispatchEvent(new Event('input'));
            } else if (e.key === ']') {
                e.preventDefault();
                const slider = document.getElementById('brushSize');
                slider.value = Math.min(50, parseInt(slider.value) + 1);
                slider.dispatchEvent(new Event('input'));
            }
            
            // Undo/Redo
            else if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !e.shiftKey) {
                e.preventDefault();
                document.getElementById('undoBtn').click();
            } else if ((e.ctrlKey || e.metaKey) && (e.key === 'y' || (e.shiftKey && e.key === 'z'))) {
                e.preventDefault();
                document.getElementById('redoBtn').click();
            }
        });
    }

    function updateActiveColorButton(color) {
        document.querySelectorAll('.color-btn').forEach(btn => {
            if (btn.dataset.color.toLowerCase() === color.toLowerCase()) {
                btn.classList.add('active');
            } else {
                btn.classList.remove('active');
            }
        });
    }

    function showWelcomeMessage() {
        console.log('%c\n✨ Welcome to Collaborative Canvas! ✨\n', 'font-size: 16px; font-weight: bold; color: #10b981;');
        console.log('%cKeyboard Shortcuts:', 'font-weight: bold; color: #6366f1;');
        console.log('  B          - Brush tool');
        console.log('  E          - Eraser tool');
        console.log('  [          - Decrease brush size');
        console.log('  ]          - Increase brush size');
        console.log('  Ctrl+Z     - Undo');
        console.log('  Ctrl+Y     - Redo\n');
        console.log('%cOpen this page in multiple browsers to collaborate!', 'color: #64748b; font-style: italic;');
    }

    // Handle page visibility changes
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
            console.log('Page hidden');
        } else {
            console.log('Page visible');
            // Reconnect if needed
            if (wsManager && !wsManager.isConnected) {
                wsManager.connect();
            }
        }
    });

    // Cleanup on page unload
    window.addEventListener('beforeunload', () => {
        if (wsManager) {
            wsManager.disconnect();
        }
    });

})();