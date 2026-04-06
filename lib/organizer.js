import fs from 'fs';
import fsp from 'fs/promises';
import path from 'path';
import { pipeline } from 'stream/promises';
import { ScannerBase } from './base.js';
import { LARGE_FILE_THRESHOLD } from './utils.js';

const CATEGORIES = {
    Documents: ['.pdf', '.docx', '.doc', '.txt', '.md', '.xlsx', '.xls', '.pptx', '.ppt', '.csv'],
    Images: ['.png', '.jpg', '.jpeg', '.gif', '.svg', '.webp', '.bmp'],
    Archives: ['.zip', '.rar', '.tar', '.gz', '.7z'],
    Code: ['.js', '.mjs', '.cjs', '.ts', '.py', '.java', '.cpp', '.c', '.h', '.html', '.css', '.json', '.rs'],
    Videos: ['.mp4', '.avi', '.mkv', '.mov', '.webm'],
    Other: [],
};

export class Organizer extends ScannerBase {
    constructor(sourceDir, outputDir) {
        super();
        this.sourceDir = sourceDir;
        this.outputDir = outputDir;
        this.summary = this.createEmptySummary();
    }

    createEmptySummary() {
        return {
            totalCopied: 0,
            totalSize: 0,
            byCategory: {
                Documents: 0,
                Images: 0,
                Archives: 0,
                Code: 0,
                Videos: 0,
                Other: 0,
            },
        };
    }

    getCategory(filePath) {
        const extension = path.extname(filePath).toLowerCase();
        for (const [category, extensions] of Object.entries(CATEGORIES)) {
            if (extensions.includes(extension)) {
                return category;
            }
        }
        return 'Other';
    }

    async organize(sourceDir = this.sourceDir, outputDir = this.outputDir) {
        this.summary = this.createEmptySummary();
        this.sourceDir = sourceDir;
        this.outputDir = outputDir;

        try {
            this.emit('organize-start', { sourceDir, outputDir, categories: Object.keys(CATEGORIES) });
            await fsp.mkdir(outputDir, { recursive: true });

            for (const category of Object.keys(CATEGORIES)) {
                const categoryPath = path.join(outputDir, category);
                await fsp.mkdir(categoryPath, { recursive: true });
                this.emit('directory-created', { category, path: categoryPath });
            }

            await this.dfsWalk(sourceDir);
            this.emit('organize-complete', this.summary);
            return this.summary;
        } catch (error) {
            await this.handleError(error, sourceDir);
            throw error;
        }
    }

    async getUniqueTargetPath(targetDir, filename) {
        const extension = path.extname(filename);
        const baseName = path.basename(filename, extension);
        let counter = 0;

        while (true) {
            const candidateName = counter === 0 ? filename : `${baseName}(${counter})${extension}`;
            const candidatePath = path.join(targetDir, candidateName);

            try {
                await fsp.access(candidatePath);
                counter += 1;
            } catch {
                return candidatePath;
            }
        }
    }

    async copyFileSmart(sourcePath, targetPath, size) {
        if (size >= LARGE_FILE_THRESHOLD) {
            await pipeline(
                fs.createReadStream(sourcePath),
                fs.createWriteStream(targetPath)
            );
            return 'stream';
        }

        await fsp.copyFile(sourcePath, targetPath);
        return 'copyFile';
    }

    async processFile(filePath) {
        try {
            const stats = await fsp.stat(filePath);
            const category = this.getCategory(filePath);
            const targetDir = path.join(this.outputDir, category);
            const targetPath = await this.getUniqueTargetPath(targetDir, path.basename(filePath));

            const fileData = {
                sourcePath: filePath,
                targetPath,
                category,
                size: stats.size,
            };

            this.emit('copy-start', fileData);
            const method = await this.copyFileSmart(filePath, targetPath, stats.size);

            this.summary.totalCopied += 1;
            this.summary.totalSize += stats.size;
            this.summary.byCategory[category] += 1;

            this.emit('copy-complete', { ...fileData, method });
        } catch (error) {
            this.emit('copy-error', { path: filePath, error });
            await this.handleError(error, filePath);
        }
    }
}
