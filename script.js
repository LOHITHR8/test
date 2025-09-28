import { ConvexClient } from "https://cdn.jsdelivr.net/npm/convex@1.27.3/dist/browser.mjs";
import { api } from "./convex/_generated/api.js";
import { CONVEX_URL } from "./convexConfig.js";

// Initialize the Convex client
const convex = new ConvexClient(CONVEX_URL);

// Global variables
let uploadedFiles = [];
let processedResults = [];

// DOM elements
const hamburger = document.querySelector('.hamburger');
const navMenu = document.querySelector('.nav-menu');
const uploadArea = document.getElementById('uploadArea');
const fileInput = document.getElementById('fileInput');
const imagePreview = document.getElementById('imagePreview');
const previewGrid = document.getElementById('previewGrid');
const processBtn = document.getElementById('processBtn');
const processing = document.getElementById('processing');
const results = document.getElementById('results');
const resultsGrid = document.getElementById('resultsGrid');
const downloadAllBtn = document.getElementById('downloadAll');

// Initialize the application
document.addEventListener('DOMContentLoaded', function() {
    initializeNavigation();
    initializeUpload();
    initializeServiceButtons();
    initializeSmoothScrolling();
    initializeAnimations();

    // Check for Convex URL and notify user
    if (CONVEX_URL) {
        showNotification('Convex backend connected!', 'success');
    } else {
        showNotification('Convex URL not found. Using local simulation.', 'error');
    }
});

// Navigation functionality
function initializeNavigation() {
    hamburger.addEventListener('click', () => {
        hamburger.classList.toggle('active');
        navMenu.classList.toggle('active');
    });

    // Close mobile menu when clicking on a link
    document.querySelectorAll('.nav-link').forEach(link => {
        link.addEventListener('click', () => {
            hamburger.classList.remove('active');
            navMenu.classList.remove('active');
        });
    });

    // Navbar scroll effect
    window.addEventListener('scroll', () => {
        const navbar = document.querySelector('.navbar');
        if (window.scrollY > 100) {
            navbar.style.background = 'rgba(255, 255, 255, 0.98)';
            navbar.style.boxShadow = '0 2px 20px rgba(0, 0, 0, 0.1)';
        } else {
            navbar.style.background = 'rgba(255, 255, 255, 0.95)';
            navbar.style.boxShadow = 'none';
        }
    });
}

// Upload functionality
function initializeUpload() {
    // Click to upload
    uploadArea.addEventListener('click', () => {
        fileInput.click();
    });

    // File input change
    fileInput.addEventListener('change', handleFileSelect);

    // Drag and drop
    uploadArea.addEventListener('dragover', handleDragOver);
    uploadArea.addEventListener('dragleave', handleDragLeave);
    uploadArea.addEventListener('drop', handleDrop);

    // Process button
    processBtn.addEventListener('click', processImages);

    // Download all button
    downloadAllBtn.addEventListener('click', downloadAllImages);
}

function handleFileSelect(e) {
    const files = Array.from(e.target.files);
    addFilesToUpload(files);
}

function handleDragOver(e) {
    e.preventDefault();
    uploadArea.classList.add('dragover');
}

function handleDragLeave(e) {
    e.preventDefault();
    uploadArea.classList.remove('dragover');
}

function handleDrop(e) {
    e.preventDefault();
    uploadArea.classList.remove('dragover');
    const files = Array.from(e.dataTransfer.files);
    addFilesToUpload(files);
}

function addFilesToUpload(files) {
    const imageFiles = files.filter(file => file.type.startsWith('image/'));
    
    if (imageFiles.length === 0) {
        showNotification('Please select valid image files', 'error');
        return;
    }

    uploadedFiles = [...uploadedFiles, ...imageFiles];
    displayImagePreviews();
    imagePreview.style.display = 'block';
}

function displayImagePreviews() {
    previewGrid.innerHTML = '';
    
    uploadedFiles.forEach((file, index) => {
        const previewItem = document.createElement('div');
        previewItem.className = 'preview-item';
        
        const img = document.createElement('img');
        img.src = URL.createObjectURL(file);
        img.alt = file.name;
        
        const removeBtn = document.createElement('button');
        removeBtn.className = 'remove-btn';
        removeBtn.innerHTML = '×';
        removeBtn.onclick = () => removeFile(index);
        
        previewItem.appendChild(img);
        previewItem.appendChild(removeBtn);
        previewGrid.appendChild(previewItem);
    });
}

function removeFile(index) {
    uploadedFiles.splice(index, 1);
    if (uploadedFiles.length === 0) {
        imagePreview.style.display = 'none';
    } else {
        displayImagePreviews();
    }
}

// Process images with AI
async function processImages() {
    if (uploadedFiles.length === 0) {
        showNotification('Please upload images first', 'error');
        return;
    }

    const selectedService = document.querySelector('input[name="service"]:checked').value;
    
    // Hide preview and show processing
    imagePreview.style.display = 'none';
    processing.style.display = 'block';
    results.style.display = 'none';

    try {
        if (!CONVEX_URL) {
            showNotification('Convex backend is not configured.', 'error');
            await simulateAIProcessing(selectedService); // Fallback to simulation
        } else {
            await processImagesWithConvex(selectedService);
        }

        // Show results
        processing.style.display = 'none';
        results.style.display = 'block';
        displayResults();
        
        showNotification('Images processed successfully!', 'success');
    } catch (error) {
        processing.style.display = 'none';
        imagePreview.style.display = 'block';
        showNotification(`Error: ${error.message}`, 'error');
        console.error('Processing error:', error);
    }
}

async function processImagesWithConvex(service) {
    processedResults = []; // Reset previous results

    // Start all uploads in parallel
    const uploadPromises = uploadedFiles.map(async (file) => {
        // 1. Get an upload URL from Convex
        const uploadUrl = await convex.mutation(api.images.generateUploadUrl);

        // 2. Upload the file to the URL
        const uploadResponse = await fetch(uploadUrl, {
            method: "POST",
            headers: { "Content-Type": file.type },
            body: file,
        });
        const { storageId } = await uploadResponse.json();

        // 3. Create an image record in the database
        const imageId = await convex.mutation(api.images.createImageRecord, {
            storageId,
            originalName: file.name,
            service,
        });

        // 4. Kick off the processing action
        await convex.action(api.images.processImage, { imageId });

        return { imageId, originalFile: file };
    });

    const initiatedJobs = await Promise.all(uploadPromises);

    // 5. Poll for results
    const pollPromises = initiatedJobs.map(async (job) => {
        let downloadUrl = null;
        // Poll for up to 60 seconds
        for (let i = 0; i < 60; i++) {
            downloadUrl = await convex.query(api.images.getImageUrl, { imageId: job.imageId });
            if (downloadUrl) break;
            await new Promise(resolve => setTimeout(resolve, 1000));
        }

        if (!downloadUrl) {
            throw new Error(`Processing timed out for ${job.originalFile.name}`);
        }

        return {
            original: job.originalFile,
            processed: null, // We will use the URL directly for display
            service,
            filename: `processed_${job.originalFile.name}`,
            downloadUrl: downloadUrl,
        };
    });

    processedResults = await Promise.all(pollPromises);
}

async function simulateAIProcessing(service) {
    // Simulate API call delay
    await new Promise(resolve => setTimeout(resolve, 3000));
    
    // Create mock processed results
    processedResults = uploadedFiles.map((file, index) => ({
        original: file,
        processed: generateMockProcessedImage(file, service),
        service: service,
        filename: `processed_${file.name}`
    }));
}

function generateMockProcessedImage(originalFile, service) {
    // In a real implementation, this would be the processed image from the API
    // For demo purposes, we'll use the original image with a filter effect
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    
    return new Promise((resolve) => {
        const img = new Image();
        img.onload = () => {
            canvas.width = img.width;
            canvas.height = img.height;
            
            // Apply different effects based on service
            switch(service) {
                case 'background-removal':
                    // Simulate background removal effect
                    ctx.filter = 'contrast(1.2) brightness(1.1)';
                    break;
                case 'product-photography':
                    // Simulate product enhancement
                    ctx.filter = 'saturate(1.3) contrast(1.1)';
                    break;
                case 'content-refinement':
                    // Simulate content refinement
                    ctx.filter = 'sharpen(1.2) brightness(1.05)';
                    break;
                case 'character-consistency':
                    // Simulate character consistency
                    ctx.filter = 'contrast(1.15) saturate(1.1)';
                    break;
            }
            
            ctx.drawImage(img, 0, 0);
            canvas.toBlob(resolve, 'image/png');
        };
        img.src = URL.createObjectURL(originalFile);
    });
}

function displayResults() {
    resultsGrid.innerHTML = '';
    
    processedResults.forEach((result, index) => {
        const resultItem = document.createElement('div');
        resultItem.className = 'result-item';
        
        const comparison = document.createElement('div');
        comparison.className = 'result-comparison';
        
        const originalImg = document.createElement('img');
        originalImg.src = URL.createObjectURL(result.original);
        originalImg.alt = 'Original';
        
        const processedImg = document.createElement('img');
        if (result.processed) {
            processedImg.src = URL.createObjectURL(result.processed);
        } else if (result.downloadUrl) {
            processedImg.src = result.downloadUrl; // fallback to server URL preview
        } else {
            processedImg.src = '';
        }
        processedImg.alt = 'Processed';
        
        const downloadBtn = document.createElement('button');
        downloadBtn.className = 'btn btn-secondary';
        downloadBtn.innerHTML = '<i class="fas fa-download"></i> Download';
        downloadBtn.onclick = () => {
            if (result.downloadUrl) {
                window.open(result.downloadUrl, '_blank');
            } else if (result.processed) {
                downloadImage(result.processed, result.filename);
            } else {
                showNotification('No processed image available.', 'error');
            }
        };
        
        comparison.appendChild(originalImg);
        comparison.appendChild(processedImg);
        resultItem.appendChild(comparison);
        resultItem.appendChild(downloadBtn);
        resultsGrid.appendChild(resultItem);
    });
}

function downloadImage(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

function downloadAllImages() {
    let any = false;
    processedResults.forEach(result => {
        if (result.downloadUrl) {
            window.open(result.downloadUrl, '_blank');
            any = true;
        } else if (result.processed) {
            downloadImage(result.processed, result.filename);
            any = true;
        }
    });
    if (any) {
        showNotification('All images downloaded!', 'success');
    } else {
        showNotification('No processed images to download yet.', 'info');
    }
}

// Service buttons functionality
function initializeServiceButtons() {
    document.querySelectorAll('.service-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const service = e.target.getAttribute('data-service');
            
            // Set the corresponding radio button
            const radioBtn = document.querySelector(`input[name="service"][value="${service}"]`);
            if (radioBtn) {
                radioBtn.checked = true;
            }
            
            // Scroll to upload section
            document.getElementById('upload').scrollIntoView({ 
                behavior: 'smooth' 
            });
            
            showNotification(`${service.replace('-', ' ')} service selected`, 'info');
        });
    });
}

// Smooth scrolling for navigation links
function initializeSmoothScrolling() {
    document.querySelectorAll('a[href^="#"]').forEach(anchor => {
        anchor.addEventListener('click', function (e) {
            e.preventDefault();
            const target = document.querySelector(this.getAttribute('href'));
            if (target) {
                target.scrollIntoView({
                    behavior: 'smooth',
                    block: 'start'
                });
            }
        });
    });
}

// Animations and scroll effects
function initializeAnimations() {
    // Intersection Observer for fade-in animations
    const observerOptions = {
        threshold: 0.1,
        rootMargin: '0px 0px -50px 0px'
    };

    const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.style.opacity = '1';
                entry.target.style.transform = 'translateY(0)';
            }
        });
    }, observerOptions);

    // Observe elements for animation
    document.querySelectorAll('.service-card, .feature-item, .pricing-card').forEach(el => {
        el.style.opacity = '0';
        el.style.transform = 'translateY(30px)';
        el.style.transition = 'opacity 0.6s ease, transform 0.6s ease';
        observer.observe(el);
    });
}

// Notification system
function showNotification(message, type = 'info') {
    // Remove existing notifications
    const existingNotification = document.querySelector('.notification');
    if (existingNotification) {
        existingNotification.remove();
    }

    const notification = document.createElement('div');
    notification.className = `notification notification-${type}`;
    notification.innerHTML = `
        <div class="notification-content">
            <span>${message}</span>
            <button class="notification-close">&times;</button>
        </div>
    `;

    // Add styles
    notification.style.cssText = `
        position: fixed;
        top: 100px;
        right: 20px;
        background: ${type === 'error' ? '#EF4444' : type === 'success' ? '#10B981' : '#4F46E5'};
        color: white;
        padding: 1rem 1.5rem;
        border-radius: 10px;
        box-shadow: 0 10px 25px rgba(0, 0, 0, 0.2);
        z-index: 10000;
        transform: translateX(100%);
        transition: transform 0.3s ease;
        max-width: 300px;
    `;

    document.body.appendChild(notification);

    // Animate in
    setTimeout(() => {
        notification.style.transform = 'translateX(0)';
    }, 100);

    // Close button functionality
    notification.querySelector('.notification-close').addEventListener('click', () => {
        notification.style.transform = 'translateX(100%)';
        setTimeout(() => notification.remove(), 300);
    });

    // Auto remove after 5 seconds
    setTimeout(() => {
        if (notification.parentNode) {
            notification.style.transform = 'translateX(100%)';
            setTimeout(() => notification.remove(), 300);
        }
    }, 5000);
}

// Contact form handling
document.addEventListener('DOMContentLoaded', function() {
    const contactForm = document.querySelector('.contact-form');
    if (contactForm) {
        contactForm.addEventListener('submit', function(e) {
            e.preventDefault();
            
            // Get form data
            const formData = new FormData(this);
            const name = this.querySelector('input[type="text"]').value;
            const email = this.querySelector('input[type="email"]').value;
            const message = this.querySelector('textarea').value;
            
            // Simulate form submission
            showNotification('Thank you for your message! We\'ll get back to you soon.', 'success');
            
            // Reset form
            this.reset();
        });
    }
});

// Pricing button handling
document.addEventListener('DOMContentLoaded', function() {
    document.querySelectorAll('.pricing-btn').forEach(btn => {
        btn.addEventListener('click', function() {
            const planName = this.closest('.pricing-card').querySelector('h3').textContent;
            showNotification(`Redirecting to ${planName} plan signup...`, 'info');
            
            // In a real application, this would redirect to a payment processor
            setTimeout(() => {
                showNotification('Payment integration coming soon!', 'info');
            }, 1500);
        });
    });
});

// API Integration placeholder
class NanoBananaAPI {
    constructor() {
        this.baseURL = 'https://api.nanobananai.com'; // Replace with actual API URL
        this.apiKey = null; // Will be set when user provides API key
    }

    async setApiKey(key) {
        this.apiKey = key;
        // Validate API key
        try {
            const response = await fetch(`${this.baseURL}/validate`, {
                headers: {
                    'Authorization': `Bearer ${key}`,
                    'Content-Type': 'application/json'
                }
            });
            return response.ok;
        } catch (error) {
            console.error('API key validation failed:', error);
            return false;
        }
    }

    async processImage(imageFile, service) {
        if (!this.apiKey) {
            throw new Error('API key not set');
        }

        const formData = new FormData();
        formData.append('image', imageFile);
        formData.append('service', service);

        try {
            const response = await fetch(`${this.baseURL}/process`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${this.apiKey}`
                },
                body: formData
            });

            if (!response.ok) {
                throw new Error(`API request failed: ${response.statusText}`);
            }

            return await response.blob();
        } catch (error) {
            console.error('Image processing failed:', error);
            throw error;
        }
    }

    async batchProcess(imageFiles, service) {
        const results = [];
        for (const file of imageFiles) {
            try {
                const processed = await this.processImage(file, service);
                results.push({
                    original: file,
                    processed: processed,
                    success: true
                });
            } catch (error) {
                results.push({
                    original: file,
                    error: error.message,
                    success: false
                });
            }
        }
        return results;
    }
}

// Initialize API instance
const nanoBananaAPI = new NanoBananaAPI();

// Export for potential use in other modules
if (typeof module !== 'undefined' && module.exports) {
    module.exports = { nanoBananaAPI, showNotification };
}
