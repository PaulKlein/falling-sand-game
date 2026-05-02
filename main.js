const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

// Grid dimensions
const width = 200;
const height = 200;
const scale = 3; // Pixel scale for rendering

canvas.width = width * scale;
canvas.height = height * scale;

// Elements definition
const EMPTY = 0;
const SAND = 1;
const WALL = 2;

// Colors
const colors = {
    [EMPTY]: [0, 0, 0, 255],        // Black background
    [SAND]: [241, 196, 15, 255],    // Yellow sand #f1c40f
    [WALL]: [127, 140, 141, 255]    // Gray wall #7f8c8d
};

// Create two grids for double buffering
let grid = new Uint8Array(width * height);
let nextGrid = new Uint8Array(width * height);

// Helper function to get 1D index from 2D coordinates
function getIndex(x, y) {
    return y * width + x;
}

// Controls State
let currentMaterial = SAND;
let brushSize = 3;
let isDrawing = false;
let lastMouseX = 0;
let lastMouseY = 0;

// UI Elements
const materialBtns = document.querySelectorAll('.material-btn');
const brushSizeInput = document.getElementById('brushSize');
const brushSizeValue = document.getElementById('brushSizeValue');
const clearBtn = document.getElementById('clearBtn');

// Event Listeners for UI
materialBtns.forEach(btn => {
    btn.addEventListener('click', (e) => {
        materialBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        
        const mat = btn.dataset.material;
        if (mat === 'sand') currentMaterial = SAND;
        else if (mat === 'wall') currentMaterial = WALL;
        else if (mat === 'erase') currentMaterial = EMPTY;
    });
});

brushSizeInput.addEventListener('input', (e) => {
    brushSize = parseInt(e.target.value);
    brushSizeValue.textContent = brushSize;
});

clearBtn.addEventListener('click', () => {
    grid.fill(EMPTY);
});

// Canvas Interaction
function getMousePos(canvas, evt) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    
    return {
        x: Math.floor(((evt.clientX - rect.left) * scaleX) / scale),
        y: Math.floor(((evt.clientY - rect.top) * scaleY) / scale)
    };
}

function drawCircle(centerX, centerY, radius, material) {
    for (let y = -radius; y <= radius; y++) {
        for (let x = -radius; x <= radius; x++) {
            if (x * x + y * y <= radius * radius) {
                const drawX = centerX + x;
                const drawY = centerY + y;
                
                if (drawX >= 0 && drawX < width && drawY >= 0 && drawY < height) {
                    // Only draw sand with a random probability to make it look scattered
                    if (material === SAND && Math.random() > 0.1) continue;
                    
                    // Don't overwrite walls with sand unless erasing
                    if (material === SAND && grid[getIndex(drawX, drawY)] === WALL) continue;

                    grid[getIndex(drawX, drawY)] = material;
                }
            }
        }
    }
}

function drawLine(x0, y0, x1, y1, radius, material) {
    const dx = Math.abs(x1 - x0);
    const dy = Math.abs(y1 - y0);
    const sx = (x0 < x1) ? 1 : -1;
    const sy = (y0 < y1) ? 1 : -1;
    let err = dx - dy;

    while(true) {
        drawCircle(x0, y0, radius, material);
        if ((x0 === x1) && (y0 === y1)) break;
        const e2 = 2 * err;
        if (e2 > -dy) { err -= dy; x0 += sx; }
        if (e2 < dx) { err += dx; y0 += sy; }
    }
}

canvas.addEventListener('mousedown', (e) => {
    isDrawing = true;
    const pos = getMousePos(canvas, e);
    lastMouseX = pos.x;
    lastMouseY = pos.y;
    drawCircle(pos.x, pos.y, brushSize, currentMaterial);
});

canvas.addEventListener('mousemove', (e) => {
    if (!isDrawing) return;
    const pos = getMousePos(canvas, e);
    drawLine(lastMouseX, lastMouseY, pos.x, pos.y, brushSize, currentMaterial);
    lastMouseX = pos.x;
    lastMouseY = pos.y;
});

canvas.addEventListener('mouseup', () => isDrawing = false);
canvas.addEventListener('mouseleave', () => isDrawing = false);

// Touch support
canvas.addEventListener('touchstart', (e) => {
    e.preventDefault();
    isDrawing = true;
    const touch = e.touches[0];
    const pos = getMousePos(canvas, touch);
    lastMouseX = pos.x;
    lastMouseY = pos.y;
    drawCircle(pos.x, pos.y, brushSize, currentMaterial);
}, { passive: false });

canvas.addEventListener('touchmove', (e) => {
    e.preventDefault();
    if (!isDrawing) return;
    const touch = e.touches[0];
    const pos = getMousePos(canvas, touch);
    drawLine(lastMouseX, lastMouseY, pos.x, pos.y, brushSize, currentMaterial);
    lastMouseX = pos.x;
    lastMouseY = pos.y;
}, { passive: false });

canvas.addEventListener('touchend', () => isDrawing = false);

// Image Data for rendering
const imageData = ctx.createImageData(width, height);
// Use an offscreen canvas to scale up the rendering, it's faster than ctx.scale with fillRect
const offscreenCanvas = document.createElement('canvas');
offscreenCanvas.width = width;
offscreenCanvas.height = height;
const offscreenCtx = offscreenCanvas.getContext('2d');

function update() {
    // Copy current grid to nextGrid
    nextGrid.set(grid);

    // Iterate from bottom to top
    for (let y = height - 2; y >= 0; y--) {
        // Randomize left/right iteration to avoid bias
        const dir = Math.random() > 0.5 ? 1 : -1;
        const startX = dir === 1 ? 0 : width - 1;
        const endX = dir === 1 ? width : -1;

        for (let x = startX; x !== endX; x += dir) {
            const i = getIndex(x, y);
            const state = grid[i];

            if (state === SAND) {
                const below = getIndex(x, y + 1);
                
                // 1. Try to fall straight down
                if (grid[below] === EMPTY) {
                    nextGrid[i] = EMPTY;
                    nextGrid[below] = SAND;
                } else {
                    // Try to fall diagonally
                    const canGoLeft = x > 0 && grid[getIndex(x - 1, y + 1)] === EMPTY && nextGrid[getIndex(x - 1, y + 1)] === EMPTY;
                    const canGoRight = x < width - 1 && grid[getIndex(x + 1, y + 1)] === EMPTY && nextGrid[getIndex(x + 1, y + 1)] === EMPTY;
                    
                    if (canGoLeft && canGoRight) {
                        // Pick random diagonal
                        const r = Math.random() > 0.5 ? 1 : -1;
                        nextGrid[i] = EMPTY;
                        nextGrid[getIndex(x + r, y + 1)] = SAND;
                    } else if (canGoLeft) {
                        nextGrid[i] = EMPTY;
                        nextGrid[getIndex(x - 1, y + 1)] = SAND;
                    } else if (canGoRight) {
                        nextGrid[i] = EMPTY;
                        nextGrid[getIndex(x + 1, y + 1)] = SAND;
                    }
                    // Else: stays in place
                }
            }
        }
    }

    // Swap grids
    const temp = grid;
    grid = nextGrid;
    nextGrid = temp;
}

function render() {
    // Update image data based on grid
    const data = imageData.data;
    for (let i = 0; i < grid.length; i++) {
        const type = grid[i];
        const color = colors[type];
        
        // Add a slight random variation to sand color for texture
        if (type === SAND) {
             // Hash function for stable randomness based on position
            const hash = Math.sin(i * 12.9898) * 43758.5453;
            const rand = hash - Math.floor(hash);
            const variation = (rand * 20) - 10;
            
            data[i * 4] = color[0] + variation; // R
            data[i * 4 + 1] = color[1] + variation; // G
            data[i * 4 + 2] = color[2] + variation; // B
        } else {
            data[i * 4] = color[0];
            data[i * 4 + 1] = color[1];
            data[i * 4 + 2] = color[2];
        }
        data[i * 4 + 3] = color[3]; // A
    }

    // Put image data on offscreen canvas
    offscreenCtx.putImageData(imageData, 0, 0);

    // Disable image smoothing for crisp pixels
    ctx.imageSmoothingEnabled = false;

    // Draw scaled up to main canvas
    ctx.drawImage(offscreenCanvas, 0, 0, canvas.width, canvas.height);
}

function gameLoop() {
    if (isDrawing) {
        drawCircle(lastMouseX, lastMouseY, brushSize, currentMaterial);
    }
    update();
    render();
    requestAnimationFrame(gameLoop);
}

// Start loop
gameLoop();
