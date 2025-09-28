const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs').promises;

// Get processed image
router.get('/download/:filename', async (req, res) => {
    try {
        const filename = req.params.filename;
        const filePath = path.join(__dirname, '../uploads', filename);
        
        // Check if file exists
        await fs.access(filePath);
        
        // Set appropriate headers
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.setHeader('Content-Type', 'image/png');
        
        // Send file
        res.sendFile(path.resolve(filePath));
        
    } catch (error) {
        console.error('Download error:', error);
        res.status(404).json({
            success: false,
            error: 'File not found'
        });
    }
});

// Get image info
router.get('/info/:filename', async (req, res) => {
    try {
        const filename = req.params.filename;
        const filePath = path.join(__dirname, '../uploads', filename);
        
        const stats = await fs.stat(filePath);
        
        res.json({
            success: true,
            info: {
                filename: filename,
                size: stats.size,
                created: stats.birthtime,
                modified: stats.mtime
            }
        });
        
    } catch (error) {
        console.error('Info error:', error);
        res.status(404).json({
            success: false,
            error: 'File not found'
        });
    }
});

// Delete processed image
router.delete('/:filename', async (req, res) => {
    try {
        const filename = req.params.filename;
        const filePath = path.join(__dirname, '../uploads', filename);
        
        await fs.unlink(filePath);
        
        res.json({
            success: true,
            message: 'File deleted successfully'
        });
        
    } catch (error) {
        console.error('Delete error:', error);
        res.status(404).json({
            success: false,
            error: 'File not found or could not be deleted'
        });
    }
});

// List all uploaded files (admin endpoint)
router.get('/list', async (req, res) => {
    try {
        const uploadsDir = path.join(__dirname, '../uploads');
        const files = await fs.readdir(uploadsDir);
        
        const fileInfos = await Promise.all(
            files.map(async (file) => {
                const filePath = path.join(uploadsDir, file);
                const stats = await fs.stat(filePath);
                return {
                    filename: file,
                    size: stats.size,
                    created: stats.birthtime,
                    modified: stats.mtime
                };
            })
        );
        
        res.json({
            success: true,
            files: fileInfos,
            count: fileInfos.length
        });
        
    } catch (error) {
        console.error('List error:', error);
        res.status(500).json({
            success: false,
            error: 'Could not list files'
        });
    }
});

module.exports = router;
