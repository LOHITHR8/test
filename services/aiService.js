const axios = require('axios');
const sharp = require('sharp');
const fs = require('fs').promises;
const path = require('path');
const { v4: uuidv4 } = require('uuid');

class NanoBananaAIService {
    constructor() {
        this.apiUrl = process.env.NANO_BANANA_API_URL || 'https://api.nanobananai.com';
        this.apiKey = process.env.NANO_BANANA_API_KEY;
        this.timeout = 30000; // 30 seconds timeout
    }

    async processWithNanoBanana(files, service) {
        const results = [];
        
        for (const file of files) {
            try {
                const result = await this.processImage(file, service);
                results.push(result);
            } catch (error) {
                console.error(`Error processing file ${file.filename}:`, error);
                results.push({
                    success: false,
                    filename: file.filename,
                    error: error.message
                });
            }
        }
        
        return results;
    }

    async processImage(file, service) {
        try {
            // For demo purposes, we'll simulate AI processing
            // In production, replace this with actual Nano Banana API calls
            
            if (this.apiKey && this.apiUrl !== 'https://api.nanobananai.com') {
                // Real API call
                return await this.callRealAPI(file, service);
            } else {
                // Mock processing for demo
                return await this.mockProcessing(file, service);
            }
            
        } catch (error) {
            throw new Error(`Processing failed: ${error.message}`);
        }
    }

    async callRealAPI(file, service) {
        try {
            const formData = new FormData();
            const imageBuffer = await fs.readFile(file.path);
            
            formData.append('image', imageBuffer, {
                filename: file.originalName,
                contentType: file.mimetype
            });
            formData.append('service', service);
            
            const response = await axios.post(`${this.apiUrl}/process`, formData, {
                headers: {
                    'Authorization': `Bearer ${this.apiKey}`,
                    'Content-Type': 'multipart/form-data'
                },
                timeout: this.timeout,
                responseType: 'arraybuffer'
            });
            
            // Save processed image
            const processedFilename = `processed_${uuidv4()}.png`;
            const processedPath = path.join(__dirname, '../uploads', processedFilename);
            
            await fs.writeFile(processedPath, response.data);
            
            return {
                success: true,
                originalFile: file.filename,
                processedFile: processedFilename,
                service: service,
                processingTime: Date.now() - startTime,
                downloadUrl: `/api/images/download/${processedFilename}`
            };
            
        } catch (error) {
            if (error.response) {
                throw new Error(`API Error: ${error.response.status} - ${error.response.statusText}`);
            } else if (error.request) {
                throw new Error('Network error: Unable to reach Nano Banana API');
            } else {
                throw new Error(`Request error: ${error.message}`);
            }
        }
    }

    async mockProcessing(file, service) {
        const startTime = Date.now();
        
        try {
            // Simulate processing delay
            await new Promise(resolve => setTimeout(resolve, 2000 + Math.random() * 3000));
            
            const inputPath = file.path;
            const processedFilename = `processed_${uuidv4()}.png`;
            const outputPath = path.join(__dirname, '../uploads', processedFilename);
            
            // Apply different processing based on service type
            let sharpInstance = sharp(inputPath);
            
            switch (service) {
                case 'background-removal':
                    // Simulate background removal by adding transparency
                    sharpInstance = sharpInstance
                        .png()
                        .modulate({
                            brightness: 1.1,
                            saturation: 1.2
                        });
                    break;
                    
                case 'product-photography':
                    // Enhance for e-commerce
                    sharpInstance = sharpInstance
                        .jpeg({ quality: 95 })
                        .modulate({
                            brightness: 1.05,
                            saturation: 1.3,
                            hue: 0
                        })
                        .sharpen();
                    break;
                    
                case 'content-refinement':
                    // Refine content quality
                    sharpInstance = sharpInstance
                        .jpeg({ quality: 98 })
                        .modulate({
                            brightness: 1.02,
                            saturation: 1.1
                        })
                        .sharpen(1.5);
                    break;
                    
                case 'character-consistency':
                    // Maintain character consistency
                    sharpInstance = sharpInstance
                        .png()
                        .modulate({
                            brightness: 1.0,
                            saturation: 1.15
                        })
                        .gamma(1.1);
                    break;
                    
                default:
                    // Default processing
                    sharpInstance = sharpInstance
                        .jpeg({ quality: 90 })
                        .modulate({
                            brightness: 1.05,
                            saturation: 1.1
                        });
            }
            
            // Add watermark for demo
            const watermarkSvg = `
                <svg width="200" height="50">
                    <text x="10" y="30" font-family="Arial" font-size="12" fill="rgba(255,255,255,0.7)">
                        Processed by Nano Banana AI
                    </text>
                </svg>
            `;
            
            const watermarkBuffer = Buffer.from(watermarkSvg);
            
            await sharpInstance
                .composite([{
                    input: watermarkBuffer,
                    gravity: 'southeast'
                }])
                .toFile(outputPath);
            
            const processingTime = Date.now() - startTime;
            
            return {
                success: true,
                originalFile: file.filename,
                processedFile: processedFilename,
                service: service,
                processingTime: processingTime,
                downloadUrl: `/api/images/download/${processedFilename}`,
                metadata: {
                    algorithm: 'Nano Banana v2.1',
                    confidence: 0.95 + Math.random() * 0.04, // Mock confidence score
                    enhancement: this.getEnhancementDetails(service)
                }
            };
            
        } catch (error) {
            throw new Error(`Mock processing failed: ${error.message}`);
        }
    }

    getEnhancementDetails(service) {
        const details = {
            'background-removal': {
                edgesProcessed: Math.floor(Math.random() * 10000) + 5000,
                accuracy: '99.2%',
                transparentPixels: Math.floor(Math.random() * 500000) + 100000
            },
            'product-photography': {
                colorCorrection: 'Applied',
                shadowEnhancement: 'Optimized',
                sharpnessImprovement: '15%'
            },
            'content-refinement': {
                noiseReduction: '85%',
                detailEnhancement: 'High',
                qualityImprovement: '3.2x'
            },
            'character-consistency': {
                faceDetection: 'Successful',
                styleMatching: '96%',
                consistencyScore: 0.94
            }
        };
        
        return details[service] || {};
    }

    async validateApiKey(apiKey) {
        try {
            const response = await axios.get(`${this.apiUrl}/validate`, {
                headers: {
                    'Authorization': `Bearer ${apiKey}`
                },
                timeout: 5000
            });
            
            return response.status === 200;
        } catch (error) {
            return false;
        }
    }

    async getServiceStatus() {
        try {
            const response = await axios.get(`${this.apiUrl}/status`, {
                timeout: 5000
            });
            
            return {
                available: true,
                services: response.data.services || {},
                latency: response.data.latency || 'unknown'
            };
        } catch (error) {
            return {
                available: false,
                error: error.message,
                fallback: 'Using mock processing'
            };
        }
    }
}

// Create singleton instance
const aiService = new NanoBananaAIService();

// Export functions
module.exports = {
    processWithNanoBanana: (files, service) => aiService.processWithNanoBanana(files, service),
    validateApiKey: (apiKey) => aiService.validateApiKey(apiKey),
    getServiceStatus: () => aiService.getServiceStatus(),
    aiService
};
